// Site Kit's analytics reports must never hold the server for minutes (they did: 3 to 8 minutes each).
//
// Site Kit is not installed on the test site, so a small stand-in (a must-use plugin written into the disposable test
// site and removed afterwards) behaves the way Site Kit does: it builds its Google client's settings through the
// `googlesitekit_http_client_config` filter, then makes calls through that client's stack of steps, with no timeout
// of its own, and retries (after a pause) when Google answers 5xx. The "Google" it calls is a server this test starts:
// it either accepts a call and never answers, or answers 503 after a long wait.
//
// The stand-in is written into the local test site's folder, so this suite only runs against that site
// (a site on another machine never gets the stand-in). Another local folder: set WP_MU_PLUGINS_DIR.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const http = require('http');
const path = require('path');

const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-analytics-limit-test.php');
const CURL_TIMED_OUT = 28;
const SLOW_503_AFTER_MS = 11_000;
// The longest pause Site Kit's retry code takes before trying again.
const RETRY_PAUSE_SECONDS = 9;

function isLocalSite(baseURL) {
  return /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(baseURL || '');
}

function standIn(googlePort) {
  return `<?php
// Test stand-in for Site Kit's Google client. Written by tests/analytics-limit.spec.js; never part of the plugin.
class SL_ESF_Test_Stack {
	private $steps = [];
	public function push( $step ) { $this->steps[] = $step; }
	// Like Guzzle's cURL handler: a timeout of 0 means "wait for ever".
	public function call( $path, $options ) {
		$handler = function ( $url, array $o ) {
			$ch = curl_init( $url );
			curl_setopt_array( $ch, [
				CURLOPT_RETURNTRANSFER     => true,
				CURLOPT_CONNECTTIMEOUT_MS  => (int) round( ( isset( $o['connect_timeout'] ) ? $o['connect_timeout'] : 0 ) * 1000 ),
				CURLOPT_TIMEOUT_MS         => (int) round( ( isset( $o['timeout'] ) ? $o['timeout'] : 0 ) * 1000 ),
			] );
			curl_exec( $ch );
			$result = [ curl_errno( $ch ), (int) curl_getinfo( $ch, CURLINFO_HTTP_CODE ) ];
			curl_close( $ch );
			return $result;
		};
		foreach ( array_reverse( $this->steps ) as $step ) {
			$handler = $step( $handler );
		}
		return $handler( 'http://127.0.0.1:${googlePort}' . $path, $options );
	}
}

// One report: several calls to Google. Like Site Kit's retry code, a 5xx answer is retried after a pause
// ($pause seconds), a timeout or any other failure ends it.
function sl_esf_test_report( $calls, $path, $pause = 0 ) {
	$config  = apply_filters( 'googlesitekit_http_client_config', [ 'handler' => new SL_ESF_Test_Stack() ] );
	$options = [];
	foreach ( [ 'timeout', 'connect_timeout' ] as $key ) {
		if ( isset( $config[ $key ] ) ) {
			$options[ $key ] = $config[ $key ];
		}
	}
	$started = microtime( true );
	$done    = [];
	for ( $i = 0; $i < $calls; $i++ ) {
		$one            = microtime( true );
		list( $error, $status ) = $config['handler']->call( $path, $options );
		$done[]         = [ 'seconds' => microtime( true ) - $one, 'curl_error' => $error, 'status' => $status ];
		if ( $pause && 503 === $status ) {
			sleep( $pause );
			continue;
		}
		if ( $pause && $error ) {
			break;
		}
	}
	return [ 'calls' => $done, 'seconds' => microtime( true ) - $started ];
}

add_action( 'rest_api_init', function () {
	// Site Kit's own address: one report that needs four calls to Google.
	register_rest_route( 'google-site-kit/v1', '/modules/analytics-4/data/report', [
		'methods' => 'GET', 'permission_callback' => '__return_true',
		'callback' => function () { return sl_esf_test_report( 4, '/report' ); },
	] );
	// Site Kit's own address again, with a Google that answers 503 late and a retry that pauses before trying again.
	register_rest_route( 'google-site-kit/v1', '/modules/search-console/data/searchanalytics', [
		'methods' => 'GET', 'permission_callback' => '__return_true',
		'callback' => function () { return sl_esf_test_report( 4, '/slow-503', ${RETRY_PAUSE_SECONDS} ); },
	] );
	// Not Site Kit's address: one call, outside any Site Kit request.
	register_rest_route( 'sl-esf-test/v1', '/one-call', [
		'methods' => 'GET', 'permission_callback' => '__return_true',
		'callback' => function () { return sl_esf_test_report( 1, '/report' ); },
	] );
	// A page that runs a Site Kit route inside itself (as Site Kit does to preload data), then makes a WordPress call to Google.
	register_rest_route( 'sl-esf-test/v1', '/preload', [
		'methods' => 'GET', 'permission_callback' => '__return_true',
		'callback' => function () {
			rest_preload_api_request( [], '/google-site-kit/v1/modules/test/data/args' );
			return [ 'google_after' => apply_filters( 'http_request_args', [ 'timeout' => 30 ], 'https://sitekit.withgoogle.com/o/oauth2/token' ) ];
		},
	] );
} );

// Inside a Site Kit request, WordPress's own calls to Google are limited and an unrelated service's are not.
add_action( 'rest_api_init', function () {
	register_rest_route( 'google-site-kit/v1', '/modules/test/data/args', [
		'methods' => 'GET', 'permission_callback' => '__return_true',
		'callback' => function () {
			return [
				'other_service' => apply_filters( 'http_request_args', [ 'timeout' => 30 ], 'https://example.org/api' ),
				'google'        => apply_filters( 'http_request_args', [ 'timeout' => 30 ], 'https://sitekit.withgoogle.com/o/oauth2/token' ),
			];
		},
	] );
} );
`;
}

test.describe.serial('Site Kit analytics time limit', () => {
  test.setTimeout(120_000);
  let google;
  let calls = 0;

  test.beforeAll(async ({ baseURL }) => {
    test.skip(!isLocalSite(baseURL), 'needs the local test site, whose mu-plugins folder this test writes to');
    // "Google": hangs, or answers 503 after a long wait.
    google = http.createServer((req, res) => {
      calls += 1;
      if (req.url === '/slow-503') {
        setTimeout(() => { res.statusCode = 503; res.end('busy'); }, SLOW_503_AFTER_MS);
      }
    });
    await new Promise((resolve) => google.listen(0, '127.0.0.1', resolve));
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, standIn(google.address().port));
  });

  test.afterAll(async () => {
    fs.rmSync(MU_FILE, { force: true });
    if (google) {
      google.closeAllConnections();
      await new Promise((resolve) => google.close(resolve));
    }
  });

  test('a Site Kit report that Google never answers ends inside 30 seconds', async ({ request }) => {
    const started = Date.now();
    const response = await request.get('/?rest_route=/google-site-kit/v1/modules/analytics-4/data/report', { timeout: 100_000 });
    const elapsed = Date.now() - started;
    expect(response.status()).toBe(200);

    const body = await response.json();
    // Every call really was waiting on Google, and each was stopped by its timeout, not answered.
    expect(calls).toBeGreaterThan(0);
    expect(body.calls).toHaveLength(4);
    for (const call of body.calls) expect(call.curl_error).toBe(CURL_TIMED_OUT);
    // The whole request, as the server sees it and as the visitor does.
    expect(body.seconds).toBeLessThan(30);
    expect(elapsed).toBeLessThan(30_000);
    // The later calls of the same request were not given a fresh timeout each (four calls of 12 seconds).
    expect(body.seconds).toBeLessThan(20);
  });

  test('a report whose retries wait on slow 503 answers still ends inside 30 seconds', async ({ request }) => {
    const started = Date.now();
    const response = await request.get('/?rest_route=/google-site-kit/v1/modules/search-console/data/searchanalytics', { timeout: 100_000 });
    const elapsed = Date.now() - started;
    expect(response.status()).toBe(200);

    const body = await response.json();
    // The first answer is a 503 that came late; the retry, after its pause, finds the budget spent and is stopped.
    expect(body.calls[0].status).toBe(503);
    expect(body.calls.at(-1).curl_error).toBe(CURL_TIMED_OUT);
    expect(body.seconds).toBeLessThan(30);
    expect(elapsed).toBeLessThan(30_000);
  });

  test('a single call to Google is stopped after 12 seconds, even outside a Site Kit request', async ({ request }) => {
    const response = await request.get('/?rest_route=/sl-esf-test/v1/one-call', { timeout: 100_000 });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.calls[0].curl_error).toBe(CURL_TIMED_OUT);
    expect(body.seconds).toBeGreaterThan(9);
    expect(body.seconds).toBeLessThan(16);
  });

  test('the budget ends with the Site Kit request, and an unrelated service keeps its own timeout', async ({ request }) => {
    // Once the Site Kit route a page ran inside itself is finished, nothing is held to what was left of its budget.
    const after = await (await request.get('/?rest_route=/sl-esf-test/v1/preload')).json();
    expect(after.google_after.timeout).toBe(30);

    // Inside one, only Google's own addresses are limited.
    const inside = await (await request.get('/?rest_route=/google-site-kit/v1/modules/test/data/args')).json();
    expect(inside.other_service.timeout).toBe(30);
    expect(inside.google.timeout).toBeLessThanOrEqual(15);
    expect(inside.google.timeout).toBeGreaterThan(10);
  });
});
