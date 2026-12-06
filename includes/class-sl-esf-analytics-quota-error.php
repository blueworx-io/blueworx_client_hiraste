<?php
/**
 * Google's "quota used up" answer, ending a Site Kit report with no further retry.
 *
 * Loaded only when Site Kit is running (it needs Site Kit's WP_Errorable). Site Kit turns this into the same
 * error it makes from Google's own answer: the same status and reason, and on Site Kit 1.190.0 or newer
 * the ten-minute hold (cacheTTL) that stops the browser asking again while the quota resets.
 */

if ( ! defined( 'ABSPATH' ) ) exit;

final class SL_ESF_Analytics_Quota_Error extends RuntimeException implements \Google\Site_Kit\Core\Contracts\WP_Errorable {

	/** @var int Google's status (403 or 429). */
	private $status;

	/** @var string Google's reason, such as rateLimitExceeded. */
	private $reason;

	public function __construct( $status, $reason, $message ) {
		parent::__construct( $message, $status );
		$this->status = (int) $status;
		$this->reason = (string) $reason;
	}

	public function to_wp_error() {
		$data = [
			'status' => $this->status,
			'reason' => $this->reason,
		];

		$ttl = '\Google\Site_Kit\Core\Modules\Module::RATE_LIMIT_CACHE_TTL';
		if ( defined( $ttl ) ) {
			$data['cacheTTL'] = constant( $ttl );
		}

		return new WP_Error( $this->status, $this->getMessage(), $data );
	}
}
