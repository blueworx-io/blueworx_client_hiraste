// Site Kit's analytics reports must never hold the server for minutes (they did: 3 to 8 minutes each).
//
// Site Kit is not installed on the test site, so a small stand-in (a must-use plugin written into the disposable test
// site and removed afterwards) behaves the way Site Kit does: it builds its Google client's settings through the
// `googlesitekit_http_client_config` filter, then makes calls through that client's stack of steps, with no timeout
// of its own, and retries (after a pause) as Google's task runner does: on a 500 or 503, or a rate-limit reason. It
// reports what Site Kit would send the browser. The "Google" it calls is a server this test starts: it never answers,
// or answers 503 / 403 (quota used up) / 429 at once or late.
//
// The stand-in goes into the test site's mu-plugins folder: `.wp-test/wp/wp-content/mu-plugins` of this checkout,
// or the folder in WP_MU_PLUGINS_DIR. One run at a time: the file is made only if it is not already there, and a
// run that finds one fails at once and says so (after a run that died, delete the file by hand: nothing here
// deletes a file it did not make). The suite skips only when the site it is pointed at is some other install
// (the route is not found), and never in CI. Any other answer from
// the site, such as a PHP error from the stand-in, fails the suite.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const http = require('http');
const path = require('path');

const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-analytics-limit-test.php');
const CURL_TIMED_OUT = 28;
const LATE_MS = 11_000;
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

// Site Kit's error contract, and the ten-minute hold Site Kit 1.190.0 gives a quota error.
namespace Google\\Site_Kit\\Core\\Contracts {
	interface WP_Errorable {
		public function to_wp_error();
	}
}
namespace Google\\Site_Kit\\Core\\Modules {
	abstract class Module {
		const RATE_LIMIT_CACHE_TTL = 600;
	}
}

namespace {
class SL_ESF_Test_Text {
	private $text;
	public function __construct( $text ) { $this->text = $text; }
	public function __toString() { return (string) $this->text; }
}

class SL_ESF_Test_Request {
	private $url;
	public function __construct( $url ) { $this->url = $url; }
	public function getMethod() { return 'POST'; }
	public function getUri() { return new SL_ESF_Test_Text( $this->url ); }
	public function getBody() { return new SL_ESF_Test_Text( '{"report":1}' ); }
}

class SL_ESF_Test_Response {
	public $status;
	public $error;
	private $body;
	public function __construct( $error, $status, $body ) { $this->error = $error; $this->status = $status; $this->body = $body; }
	public function getStatusCode() { return $this->status; }
	public function getBody() { return new SL_ESF_Test_Text( $this->body ); }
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
	// The options a call to $url would be sent with, without sending it.
	public function options_for( $url, $options ) {
		$seen    = null;
		$handler = function ( $request, array $o ) use ( &$seen ) {
			$seen = $o;
			return new SL_ESF_Test_Promise( new SL_ESF_Test_Response( 0, 200, '{}' ) );
		};
		foreach ( array_reverse( $this->steps ) as $step ) {
			$handler = $step( $handler );
		}
		$handler( new SL_ESF_Test_Request( $url ), $options )->wait();
		return $seen;
	}
	public function call( $path, $options ) {
		$handler = function ( $request, array $o ) {
			$ch = curl_init( (string) $request->getUri() );
			curl_setopt_array( $ch, [
				CURLOPT_RETURNTRANSFER     => true,
				CURLOPT_CONNECTTIMEOUT_MS  => (int) round( ( isset( $o['connect_timeout'] ) ? $o['connect_timeout'] : 0 ) * 1000 ),
				CURLOPT_TIMEOUT_MS         => (int) round( ( isset( $o['timeout'] ) ? $o['timeout'] : 0 ) * 1000 ),
			] );
			$text     = curl_exec( $ch );
			$response = new SL_ESF_Test_Response( curl_errno( $ch ), (int) curl_getinfo( $ch, CURLINFO_HTTP_CODE ), is_string( $text ) ? $text : '' );
			curl_close( $ch );
			return new SL_ESF_Test_Promise( $response );
		};
		foreach ( array_reverse( $this->steps ) as $step ) {
			$handler = $step( $handler );
		}
		return $handler( new SL_ESF_Test_Request( 'http://127.0.0.1:${googlePort}' . $path ), $options );
	}
}

// Whether Site Kit's retry code (Google's task runner) asks again after this answer: a 500 or 503, or any
// answer whose first error's reason is a rate limit.
function sl_esf_test_retried( $response ) {
	if ( in_array( $response->status, [ 500, 503 ], true ) ) {
		return true;
	}
	$json = json_decode( (string) $response->getBody(), true );
	return isset( $json['error']['errors'][0]['reason'] ) && in_array( $json['error']['errors'][0]['reason'], [ 'rateLimitExceeded', 'userRateLimitExceeded' ], true );
}

// One report: several calls to Google. Like Site Kit's retry code, an answer it retries is asked again after a
// pause ($pause seconds), three times at most; a timeout, or a call the plugin stops, ends it. The report's
// "outcome" is what Site Kit would send the browser.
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
	$retries = 0;
	$outcome = null;
	for ( $i = 0; $i < $calls; $i++ ) {
		$one = microtime( true );
		try {
			$response = $config['handler']->call( $path, $options )->wait();
		} catch ( \\${SK}\\Exception\\ConnectException $e ) {
			$done[]  = [ 'seconds' => microtime( true ) - $one, 'stopped' => true ];
			$outcome = [ 'status' => 500 ];
			break;
		} catch ( \\Google\\Site_Kit\\Core\\Contracts\\WP_Errorable $e ) {
			// Site Kit sends this error's own status, reason and hold to the browser.
			$done[]  = [ 'seconds' => microtime( true ) - $one, 'stopped' => true ];
			$outcome = $e->to_wp_error()->get_error_data();
			break;
		}
		$done[] = [ 'seconds' => microtime( true ) - $one, 'curl_error' => $response->error, 'status' => $response->status ];
		if ( $pause && sl_esf_test_retried( $response ) && $retries < 3 ) {
			$retries++;
			sleep( $pause );
			continue;
		}
		if ( $pause && 200 === $response->status ) {
			$retries = 0;
			continue; // a good answer: the report goes on to its next call
		}
		if ( $pause ) {
			// Anything else ends a retrying report with Google's own answer.
			$json    = json_decode( (string) $response->getBody(), true );
			$outcome = [ 'status' => $response->status, 'reason' => isset( $json['error']['errors'][0]['reason'] ) ? $json['error']['errors'][0]['reason'] : '' ];
			break;
		}
	}
	return [ 'calls' => $done, 'outcome' => $outcome, 'seconds' => microtime( true ) - $started ];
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
	// Reports whose calls Google answers as the test server says (see its sequences), with retries that pause 1 second.
	foreach ( [ 'third-late', 'first-late', 'quota-late', 'rate-limited', 'quota-early', 'all-503', 'recovers' ] as $name ) {
		register_rest_route( 'google-site-kit/v1', '/modules/test/data/' . $name, $open + [
			'callback' => function () use ( $name ) { return sl_esf_test_report( 4, '/' . $name, 1 ); },
		] );
	}
	// The options Site Kit's client would send a report call and a PageSpeed audit with.
	register_rest_route( 'google-site-kit/v1', '/modules/test/data/pagespeed', $open + [
		'callback' => function () {
			$config  = apply_filters( 'googlesitekit_http_client_config', [ 'handler' => new SL_ESF_Test_Stack() ] );
			$options = [ 'timeout' => $config['timeout'], 'connect_timeout' => $config['connect_timeout'] ];
			return [
				'report'    => $config['handler']->options_for( 'https://analyticsdata.googleapis.com/v1beta/properties/1:runReport', $options ),
				'pagespeed' => $config['handler']->options_for( 'https://pagespeedonline.googleapis.com/pagespeedonline/v5/runPagespeed?url=x', $options ),
			];
		},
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

// What "Google" answers to each call of a report, in order; after the list, a 503 at once.
const QUOTA = JSON.stringify({ error: { code: 403, errors: [{ reason: 'rateLimitExceeded' }] } });
const SEQUENCES = {
  'third-late': [{ status: 503 }, { status: 503 }, { status: 503, after: LATE_MS }],
  'first-late': [{ status: 503, after: LATE_MS }],
  'quota-late': [{ status: 403, body: QUOTA }, { status: 403, body: QUOTA, after: LATE_MS }],
  'rate-limited': [{ status: 429, body: QUOTA, after: LATE_MS }, { status: 429, body: QUOTA, after: 2_000 }],
  'quota-early': [{ status: 403, body: QUOTA }, { status: 403, body: QUOTA }, { status: 403, body: QUOTA }, { status: 403, body: QUOTA }],
  'recovers': [{ status: 503 }, { status: 200 }, { status: 503, after: LATE_MS }],
  'all-503': [],
};

// Makes the stand-in file, only when no other run's is there. Returns false when one is.
function writeStandIn(port) {
  fs.mkdirSync(MU_DIR, { recursive: true });
  try {
    fs.writeFileSync(MU_FILE, standIn(port), { flag: 'wx' });
    return true;
  } catch (error) {
    if (error.code === 'EEXIST') return false;
    throw error;
  }
}

test.describe.serial('Site Kit analytics time limit', () => {
  test.setTimeout(120_000);
  let google;
  let calls = 0;
  const answered = {};
  // Only the run that wrote the stand-in takes it away again.
  let written = false;

  test.beforeAll(async ({ request }) => {
    // "Google": never answers, or answers as a sequence says.
    google = http.createServer((req, res) => {
      calls += 1;
      const name = req.url.slice(1);
      if (!(name in SEQUENCES)) return; // never answers
      const step = SEQUENCES[name][answered[name] || 0] || { status: 503 };
      answered[name] = (answered[name] || 0) + 1;
      setTimeout(() => { res.statusCode = step.status; res.end(step.body || 'busy'); }, step.after || 0);
    });
    await new Promise((resolve) => google.listen(0, '127.0.0.1', resolve));
    const port = google.address().port;

    written = writeStandIn(port);
    // Fails rather than skips, so a file left by a run that died cannot make every later run pass unchecked.
    expect(written, `${MU_FILE} is already there: another run is using this site (runs must not overlap), or an earlier run died and left it, in which case delete it`).toBe(true);

    // Is the site we are pointed at the one that loads that folder? Another install does not know the route
    // (404: skip). Anything else that is not the right answer, such as a PHP error from the stand-in, fails.
    const ping = await request.get('/?rest_route=/sl-esf-test/v1/ping');
    // In CI the site is always the local one, so a stand-in that did not load fails there instead of skipping.
    const unknownRoute = ping.status() === 404 && !process.env.CI;
    test.skip(unknownRoute, 'the site under test does not load the stand-in from the mu-plugins folder this test writes to (set WP_MU_PLUGINS_DIR to its folder)');
    expect(ping.status(), 'the stand-in loads on the test site').toBe(200);
    expect((await ping.json()).port).toBe(port);
  });

  test.afterAll(async () => {
    if (written) fs.rmSync(MU_FILE, { force: true });
    if (google) {
      google.closeAllConnections();
      await new Promise((resolve) => google.close(resolve));
    }
  });

  async function report(request, name) {
    const response = await request.get('/?rest_route=/google-site-kit/v1/modules/test/data/' + name, { timeout: 100_000 });
    expect(response.status()).toBe(200);
    return response.json();
  }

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

  test('a late third 503 does not start a retry pause that will not fit', async ({ request }) => {
    const body = await report(request, 'third-late');
    // Two quick 503s, then a third that comes 13 seconds in. The third retry could pause up to 9 seconds,
    // and only 2 are left: the report ends there. (With the pause it would have run about 22 seconds.)
    expect(body.calls).toHaveLength(3);
    expect(body.calls[2].stopped).toBe(true);
    expect(body.seconds).toBeLessThan(16);
  });

  test('a first retry that fits is allowed, even after a late 503', async ({ request }) => {
    const body = await report(request, 'first-late');
    // The first 503 comes 11 seconds in. The first retry pauses 1.5 seconds at most and 4 are left, so Site Kit
    // may ask again; it is the next answer, whose retry would not fit, that ends the report.
    expect(body.calls[0].status).toBe(503);
    expect(body.calls[0].stopped).toBeUndefined();
    expect(body.calls.length).toBeGreaterThan(1);
    expect(body.seconds).toBeLessThan(16);
  });

  test('a late quota answer (403) starts no pause, and still ends with the quota error and its ten-minute hold', async ({ request }) => {
    const body = await report(request, 'quota-late');
    // A quick 403 is retried (the pause fits). The second comes 12 seconds in: its 3.75-second pause would not
    // fit, so the report ends there, with the same quota error rather than a time-out.
    expect(body.calls).toHaveLength(2);
    expect(body.calls[0].status).toBe(403);
    expect(body.calls[1].stopped).toBe(true);
    expect(body.outcome).toEqual({ status: 403, reason: 'rateLimitExceeded', cacheTTL: 600 });
    expect(body.seconds).toBeLessThan(16);
  });

  test('quota answers that come early are retried as Site Kit does, and the last one is passed on', async ({ request }) => {
    const body = await report(request, 'quota-early');
    expect(body.calls).toHaveLength(4);
    expect(body.calls.some((call) => call.stopped)).toBe(false);
    expect(body.outcome).toEqual({ status: 403, reason: 'rateLimitExceeded' });
  });

  test('the retry count starts again after an answer Site Kit does not retry', async ({ request }) => {
    const body = await report(request, 'recovers');
    // A 503, a good answer, then the same call's 503 comes 12 seconds in. Counted from the good answer it is a
    // first retry (1.5 seconds, and 3 are left): allowed. Counted on from the first 503 it would be a second
    // (3.75 seconds): stopped.
    expect(body.calls.slice(0, 3).map((call) => call.status)).toEqual([503, 200, 503]);
    expect(body.calls[2].stopped).toBeUndefined();
    expect(body.seconds).toBeLessThan(16);
  });

  test('a late 429 is retried while the pause fits, then ends with the 429 and its ten-minute hold', async ({ request }) => {
    const body = await report(request, 'rate-limited');
    // The first 429 comes 11 seconds in: a first retry (1.5 seconds) fits. The second comes about 14 seconds in:
    // its pause would not fit, so the report ends with the 429, not a time-out.
    expect(body.calls).toHaveLength(2);
    expect(body.calls[0].status).toBe(429);
    expect(body.calls[1].stopped).toBe(true);
    expect(body.outcome).toEqual({ status: 429, reason: 'rateLimitExceeded', cacheTTL: 600 });
    expect(body.seconds).toBeLessThan(16);
  });

  test('early 503 answers are still retried', async ({ request }) => {
    const body = await report(request, 'all-503');
    expect(body.calls).toHaveLength(4);
    for (const call of body.calls) expect(call.status).toBe(503);
    expect(body.calls.some((call) => call.stopped)).toBe(false);
    expect(body.seconds).toBeLessThan(10);
  });

  test('a PageSpeed audit keeps Google\'s own two minutes; a report call keeps the short limit', async ({ request }) => {
    const body = await (await request.get('/?rest_route=/google-site-kit/v1/modules/test/data/pagespeed')).json();
    expect(body.pagespeed.timeout).toBe(120);
    expect(body.report.timeout).toBeLessThanOrEqual(12);
  });

  test('the budget also starts when the Site Kit address is written in other letters', async ({ request }) => {
    const inside = await (await request.get('/?rest_route=/Google-Site-Kit/v1/modules/test/data/args')).json();
    expect(inside.site_kit.timeout).toBeLessThanOrEqual(15);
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
