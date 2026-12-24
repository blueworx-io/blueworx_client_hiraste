<?php
/**
 * Settings > Property templates: four switches, one for each template that is now built in code.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

final class SL_ESF_Templates_Settings {

	const PAGE   = 'sl-esf-property-templates';
	const ACTION = 'sl_esf_save_property_templates';
	const NONCE  = 'sl_esf_property_templates';

	public function __construct() {
		add_action( 'admin_menu', [ $this, 'register_page' ] );
		add_action( 'admin_enqueue_scripts', [ $this, 'enqueue' ] );
		add_action( 'admin_post_' . self::ACTION, [ $this, 'save' ] );
	}

	public function register_page(): void {
		add_options_page(
			__( 'Property templates', 'blueworx-hiraste-enhancements' ),
			__( 'Property templates', 'blueworx-hiraste-enhancements' ),
			'manage_options',
			self::PAGE,
			[ $this, 'render' ]
		);
	}

	/**
	 * @param string $hook_suffix The admin screen being opened.
	 */
	public function enqueue( $hook_suffix ): void {
		if ( 'settings_page_' . self::PAGE !== $hook_suffix ) {
			return;
		}
		if ( function_exists( 'blueworx_admin_design_enqueue' ) ) {
			blueworx_admin_design_enqueue();
		}
	}

	/**
	 * The four templates: the switch's key, its name and what it does.
	 *
	 * @return array<string, array{title: string, body: string}>
	 */
	private static function templates(): array {
		return [
			'search'  => [
				'title' => __( 'Search results', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Replaces the Elementor template hiraste-search-results-archive. Searches for properties show the built-in page and cards.', 'blueworx-hiraste-enhancements' ),
			],
			'archive' => [
				'title' => __( 'Property listings', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Replaces the Elementor template hiraste-archive-loop-template. The property list and each destination, collection and amenity page show the built-in page and cards.', 'blueworx-hiraste-enhancements' ),
			],
			'related' => [
				'title' => __( 'Related properties', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Replaces the Elementor template single-property-related-loop-item. Each property page ends with other properties from the same destination or collection. The Elementor related list on the property page is replaced by this one, in the same place, while this is on.', 'blueworx-hiraste-enhancements' ),
			],
			'single'  => [
				'title' => __( 'Property pages', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Replaces the Elementor single-property template. Each property page is drawn by the plugin: its overview, photos, rooms, amenities, units, team, reviews, how to get there and properties like it. Its addresses stay the same.', 'blueworx-hiraste-enhancements' ),
			],
		];
	}

	public function render(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You do not have permission to open this page.', 'blueworx-hiraste-enhancements' ), '', [ 'response' => 403 ] );
		}

		$saved = get_option( SL_ESF_Property_Templates::OPTION, [] );
		$saved = is_array( $saved ) ? $saved : [];
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Only shows that a save has happened.
		$updated = isset( $_GET['updated'] ) && '1' === sanitize_text_field( wp_unslash( $_GET['updated'] ) );
		?>
		<div class="bw-admin bw-page">
			<header class="bw-pagehead">
				<div class="bw-pagehead__titles">
					<p class="bw-pagehead__eyebrow"><?php esc_html_e( 'Hiraste Travel', 'blueworx-hiraste-enhancements' ); ?></p>
					<h1 class="bw-pagehead__h1"><?php esc_html_e( 'Property templates', 'blueworx-hiraste-enhancements' ); ?></h1>
					<p class="bw-pagehead__lede"><?php esc_html_e( 'Switch each page over from its Elementor template to the faster built-in one. Switch it off again to go back at once.', 'blueworx-hiraste-enhancements' ); ?></p>
				</div>
			</header>
			<div class="bw-page__body">
				<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
					<input type="hidden" name="action" value="<?php echo esc_attr( self::ACTION ); ?>" />
					<?php wp_nonce_field( self::NONCE ); ?>
					<div class="bw-panels" style="padding-bottom:24px">
						<?php if ( $updated ) : ?>
							<div class="bw-notice bw-notice--success" role="status">
								<div class="bw-notice__body"><p class="bw-notice__text"><?php esc_html_e( 'Changes saved.', 'blueworx-hiraste-enhancements' ); ?></p></div>
							</div>
						<?php endif; ?>
						<section class="bw-card">
							<div class="bw-card__head">
								<div class="bw-card__titles">
									<p class="bw-card__eyebrow"><?php esc_html_e( 'Templates', 'blueworx-hiraste-enhancements' ); ?></p>
									<h2 class="bw-card__title"><?php esc_html_e( 'Use the built-in version of', 'blueworx-hiraste-enhancements' ); ?></h2>
								</div>
							</div>
							<div class="bw-card__body">
								<div style="display:flex;flex-direction:column;gap:16px">
									<?php foreach ( self::templates() as $key => $template ) : ?>
										<label class="bw-switch">
											<input type="checkbox" role="switch" name="templates[<?php echo esc_attr( $key ); ?>]" value="1" <?php checked( ! empty( $saved[ $key ] ) ); ?> />
											<span class="bw-switch__track"><span class="bw-switch__thumb"></span></span>
											<span class="bw-switch__label"><?php echo esc_html( $template['title'] ); ?><small><?php echo esc_html( $template['body'] ); ?></small></span>
										</label>
									<?php endforeach; ?>
								</div>
							</div>
						</section>
					</div>
					<div class="bw-savebar">
						<p class="bw-savebar__hint"><?php esc_html_e( 'Pages change as soon as you save.', 'blueworx-hiraste-enhancements' ); ?></p>
						<button type="submit" class="bw-btn bw-btn--primary"><?php esc_html_e( 'Save changes', 'blueworx-hiraste-enhancements' ); ?></button>
					</div>
				</form>
			</div>
		</div>
		<?php
	}

	public function save(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You do not have permission to do this.', 'blueworx-hiraste-enhancements' ), '', [ 'response' => 403 ] );
		}
		check_admin_referer( self::NONCE );

		$posted = isset( $_POST['templates'] ) && is_array( $_POST['templates'] )
			? array_map( 'sanitize_text_field', wp_unslash( $_POST['templates'] ) )
			: [];

		$options = [];
		foreach ( SL_ESF_Property_Templates::SWITCHES as $key ) {
			$options[ $key ] = ! empty( $posted[ $key ] ) ? 1 : 0;
		}
		update_option( SL_ESF_Property_Templates::OPTION, $options );

		wp_safe_redirect( add_query_arg( [ 'page' => self::PAGE, 'updated' => '1' ], admin_url( 'options-general.php' ) ) );
		exit;
	}
}
