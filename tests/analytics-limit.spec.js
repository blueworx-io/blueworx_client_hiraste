// Site Kit's analytics reports must never hold the server for minutes (they did: 3 to 8 minutes each).
//
// Site Kit is not installed on the test site, so a small stand-in (a must-use plugin written into the disposable test
// site and removed afterwards) behaves the way Site Kit does: it builds its Google client's settings through the
// `googlesitekit_http_client_config` filter, then makes calls through that client's stack of steps, with no timeout
// of its own. The "Google" it calls is a server this test starts that accepts a call and never answers.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const http = require('http');
const path = require('path');

const MU_DIR = path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-analytics-limit-test.php');
const CURL_TIMED_OUT = 28;

function standIn(googlePort) {
  return `<?php
// Test stand-in for Site Kit's Google client. Written by tests/analytics-limit.spec.js; never part of the plugin.
class SL_ESF_Test_Stack {
	private $steps = [];
	public function push( $step ) { $this->steps[] = $step; }
	// Like Guzzle's cURL handler: a timeout of 0 means "wait for ever".
	public function call( $options ) {
		$handler = function ( $url, array $o ) {
			$ch = curl_init( $url );
			curl_setopt_array( $ch, [
				CURLOPT_RETURNTRANSFER     => true,
				CURLOPT_CONNECTTIMEOUT_MS  => (int) round( ( isset( $o['connect_timeout'] ) ? $o['connect_timeout'] : 0 ) * 1000 ),
				CURLOPT_TIMEOUT_MS         => (int) round( ( isset( $o['timeout'] ) ? $o['timeout'] : 0 ) * 1000 ),
			] );
			curl_exec( $ch );
			$error = curl_errno( $ch );
			curl_close( $ch );
			return $error;
		};
		foreach ( array_reverse( $this->steps ) as $step ) {
			$handler = $step( $handler );
		}
		return $handler( 'http://127.0.0.1:${googlePort}/report', $options );
	}
}

function sl_esf_test_report( $calls ) {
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
		$one    = microtime( true );
		$error  = $config['handler']->call( $options );
		$done[] = [ 'seconds' => microtime( true ) - $one, 'curl_error' => $error ];
	}
	return [ 'calls' => $done, 'seconds' => microtime( true ) - $started ];
}

add_action( 'rest_api_init', function () {
	// Site Kit's own address: one report that needs four calls to Google.
	register_rest_route( 'google-site-kit/v1', '/modules/analytics-4/data/report', [
		'methods' => 'GET', 'permission_callback' => '__return_true',
		'callback' => function () { return sl_esf_test_report( 4 ); },
	] );
	// Not Site Kit's address: one call, outside any Site Kit request.
	register_rest_route( 'sl-esf-test/v1', '/one-call', [
		'methods' => 'GET', 'permission_callback' => '__return_true',
		'callback' => function () { return sl_esf_test_report( 1 ); },
	] );
} );
`;
}

test.describe.serial('Site Kit analytics time limit', () => {
  test.setTimeout(120_000);
  let google;
  let calls = 0;

  test.beforeAll(async () => {
    // "Google": accepts a call and never answers.
    google = http.createServer(() => { calls += 1; });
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
    // And the later calls of the same request were not given a fresh timeout each.
    expect(body.seconds).toBeLessThan(25);
  });

  test('a single call to Google is stopped after 15 seconds, even outside a Site Kit request', async ({ request }) => {
    const response = await request.get('/?rest_route=/sl-esf-test/v1/one-call', { timeout: 100_000 });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.calls[0].curl_error).toBe(CURL_TIMED_OUT);
    expect(body.seconds).toBeGreaterThan(10);
    expect(body.seconds).toBeLessThan(20);
  });
});
