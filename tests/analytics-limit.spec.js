// Site Kit's analytics reports must never hold the server for minutes (they did: 3 to 8 minutes each).
//
// Site Kit is not installed on the test site, so a small stand-in (a must-use plugin written into the disposable test
// site and removed afterwards) behaves the way Site Kit does: it builds its Google client's settings through the
// `googlesitekit_http_client_config` filter, then makes calls through that client's stack of steps, with no timeout
// of its own, and retries (after a pause) when Google answers 5xx. The "Google" it calls is a server this test starts:
// it never answers, or answers 503 late, or answers 503 at once.
//
// The stand-in goes into the test site's mu-plugins folder: `.wp-test/wp/wp-content/mu-plugins` of this checkout,
// or the folder in WP_MU_PLUGINS_DIR. The suite checks the site it is pointed at has picked the stand-in up, and
// skips itself (it does not fail) when that site is some other install.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const http = require('http');
const path = require('path');

const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
// One file for each run, so a run never touches another run's.
const MU_FILE = path.join(MU_DIR, `sl-esf-analytics-limit-test-${process.pid}.php`);
const CURL_TIMED_OUT = 28;
const SLOW_503_AFTER_MS = 11_000;
// The longest pause Site Kit's retry code takes before trying again.
const RETRY_PAUSE_SECONDS = 9;
const SK = String.raw`Google\Site_Kit_Dependencies\GuzzleHttp`;

function standIn(googlePort) {
  return `<?php
// Test stand-in for Site Kit's Google client. Written by tests/analytics-limit.spec.js; never part of the plugin.
namespace ${SK}\\Exception {
	// What Guzzle throws when a call times out.
	class ConnectException extends \\RuntimeException {
		public function __construct( $message, $request = null ) { parent::__construct( $message ); }
	}
}

namespace {
class SL_ESF_Test_Response {
	public $status;
	public $error;
	public function __construct( $error, $status ) { $this->error = $error; $this->status = $status; }
	public function getStatusCode() { return $this->status; }
}

// Enough of Guzzle's promise: "then" runs at once, and an exception from it goes to whoever waits.
class SL_ESF_Test_Promise {
	private $value;
	public function __construct( $value ) { $this->value = $value; }
	public function then( $on_done ) { return new self( $on_done( $this->value ) ); }
	public function wait() { return $this->value; }
}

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
			$response = new SL_ESF_Test_Response( curl_errno( $ch ), (int) curl_getinfo( $ch, CURLINFO_HTTP_CODE ) );
			curl_close( $ch );
			return new SL_ESF_Test_Promise( $response );
		};
		foreach ( array_reverse( $this->steps ) as $step ) {
			$handler = $step( $handler );
		}
		return $handler( 'http://127.0.0.1:${googlePort}' . $path, $options );
	}
}

// One report: several calls to Google. Like Site Kit's retry code, a 5xx answer is retried after a pause
// ($pause seconds); a timeout, or a call the plugin stops, ends it.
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
		$one = microtime( true );
		try {
			$response = $config['handler']->call( $path, $options )->wait();
		} catch ( \\${SK}\\Exception\\ConnectException $e ) {
			$done[] = [ 'seconds' => microtime( true ) - $one, 'stopped' => true ];
			break;
		}
		$done[] = [ 'seconds' => microtime( true ) - $one, 'curl_error' => $response->error, 'status' => $response->status ];
		if ( $pause && 503 === $response->status ) {
			sleep( $pause );
			continue;
		}
		if ( $pause && $response->error ) {
			break;
		}
	}
	return [ 'calls' => $done, 'seconds' => microtime( true ) - $started ];
}

function sl_esf_test_args() {
	return [
		'other_service' => apply_filters( 'http_request_args', [ 'timeout' => 30 ], 'https://example.org/api' ),
		'maps'          => apply_filters( 'http_request_args', [ 'timeout' => 30 ], 'https://maps.googleapis.com/maps/api/geocode/json' ),
		'site_kit'      => apply_filters( 'http_request_args', [ 'timeout' => 30 ], 'https://sitekit.withgoogle.com/o/oauth2/token/' ),
	];
}

add_action( 'rest_api_init', function () {
	$open = [ 'methods' => 'GET', 'permission_callback' => '__return_true' ];

	// Proves the site the suite is pointed at is the one this file was written for.
	register_rest_route( 'sl-esf-test/v1', '/ping', $open + [ 'callback' => function () { return [ 'port' => ${googlePort} ]; } ] );

	// Site Kit's own address: one report that needs four calls to Google, which never answers.
	register_rest_route( 'google-site-kit/v1', '/modules/analytics-4/data/report', $open + [
		'callback' => function () { return sl_esf_test_report( 4, '/report' ); },
	] );
	// A Google that answers 503 late, and a retry that would pause ${RETRY_PAUSE_SECONDS} seconds.
	register_rest_route( 'google-site-kit/v1', '/modules/search-console/data/searchanalytics', $open + [
		'callback' => function () { return sl_esf_test_report( 4, '/slow-503', ${RETRY_PAUSE_SECONDS} ); },
	] );
	// A Google that answers 503 at once: Site Kit may still retry.
	register_rest_route( 'google-site-kit/v1', '/modules/tagmanager/data/accounts', $open + [
		'callback' => function () { return sl_esf_test_report( 4, '/fast-503', 1 ); },
	] );
	// Site Kit routes that make WordPress calls, one that works and one that fails.
	register_rest_route( 'google-site-kit/v1', '/modules/test/data/args', $open + [ 'callback' => 'sl_esf_test_args' ] );
	register_rest_route( 'google-site-kit/v1', '/modules/test/data/fail', $open + [
		'callback' => function () { return new WP_Error( 'sl_esf_test_failed', 'No.', [ 'status' => 500 ] ); },
	] );
	// Not Site Kit's address: one call, outside any Site Kit request.
	register_rest_route( 'sl-esf-test/v1', '/one-call', $open + [
		'callback' => function () { return sl_esf_test_report( 1, '/report' ); },
	] );
	// A page that runs Site Kit routes inside itself (as Site Kit does to preload data), one that works and
	// one that fails, then makes WordPress calls of its own.
	register_rest_route( 'sl-esf-test/v1', '/preload', $open + [
		'callback' => function () {
			rest_preload_api_request( [], '/google-site-kit/v1/modules/test/data/args' );
			rest_preload_api_request( [], '/google-site-kit/v1/modules/test/data/fail' );
			return [ 'after' => sl_esf_test_args() ];
		},
	] );
} );
}
`;
}

test.describe.serial('Site Kit analytics time limit', () => {
  test.setTimeout(120_000);
  let google;
  let calls = 0;
  // Only the run that wrote the stand-in takes it away again.
  let written = false;

  test.beforeAll(async ({ request }) => {
    // "Google": never answers, or answers 503 (late or at once).
    google = http.createServer((req, res) => {
      calls += 1;
      if (req.url === '/slow-503') {
        setTimeout(() => { res.statusCode = 503; res.end('busy'); }, SLOW_503_AFTER_MS);
      } else if (req.url === '/fast-503') {
        res.statusCode = 503;
        res.end('busy');
      }
    });
    await new Promise((resolve) => google.listen(0, '127.0.0.1', resolve));
    const port = google.address().port;

    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, standIn(port));
    written = true;

    // Is the site we are pointed at the one that loads that folder?
    const ping = await request.get('/?rest_route=/sl-esf-test/v1/ping');
    const mine = ping.ok() && (await ping.json().catch(() => ({}))).port === port;
    test.skip(!mine, 'the site under test does not load the stand-in from the mu-plugins folder this test writes to (set WP_MU_PLUGINS_DIR to its folder)');
  });

  test.afterAll(async () => {
    if (written) fs.rmSync(MU_FILE, { force: true });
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

  test('a late 503 does not start a retry pause that will not fit', async ({ request }) => {
    const response = await request.get('/?rest_route=/google-site-kit/v1/modules/search-console/data/searchanalytics', { timeout: 100_000 });
    expect(response.status()).toBe(200);

    const body = await response.json();
    // Google answered 503 after 11 of the 15 seconds. Four seconds are left, and a pause could take nine:
    // the report ends there. (With the pause it would have run about 20 seconds.)
    expect(body.calls).toHaveLength(1);
    expect(body.calls[0].stopped).toBe(true);
    expect(body.seconds).toBeGreaterThan(9);
    expect(body.seconds).toBeLessThan(15);
  });

  test('an early 503 is still retried', async ({ request }) => {
    const response = await request.get('/?rest_route=/google-site-kit/v1/modules/tagmanager/data/accounts', { timeout: 100_000 });
    const body = await response.json();
    expect(body.calls).toHaveLength(4);
    for (const call of body.calls) expect(call.status).toBe(503);
    expect(body.seconds).toBeLessThan(10);
  });

  test('a single call to Google is stopped after 12 seconds, even outside a Site Kit request', async ({ request }) => {
    const response = await request.get('/?rest_route=/sl-esf-test/v1/one-call', { timeout: 100_000 });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.calls[0].curl_error).toBe(CURL_TIMED_OUT);
    expect(body.seconds).toBeGreaterThan(9);
    expect(body.seconds).toBeLessThan(16);
  });

  test('the budget ends with the Site Kit route, even a failed one; only Site Kit\'s own calls are limited', async ({ request }) => {
    // A page that ran a Site Kit route inside itself, a working one and a failing one: nothing after is limited.
    const preload = await (await request.get('/?rest_route=/sl-esf-test/v1/preload')).json();
    expect(preload.after.site_kit.timeout).toBe(30);
    expect(preload.after.other_service.timeout).toBe(30);

    // Inside a Site Kit route, only Site Kit's sign-in service is limited, not another plugin's call to Google.
    const inside = await (await request.get('/?rest_route=/google-site-kit/v1/modules/test/data/args')).json();
    expect(inside.site_kit.timeout).toBeLessThanOrEqual(15);
    expect(inside.site_kit.timeout).toBeGreaterThan(10);
    expect(inside.maps.timeout).toBe(30);
    expect(inside.other_service.timeout).toBe(30);
  });
});
