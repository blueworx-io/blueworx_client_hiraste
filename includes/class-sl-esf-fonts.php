<?php
/**
 * Hiraste's own typefaces, offered in the theme's Design screen: Merriweather (headings), Nunito Sans (body) and
 * Square Peg (the handwritten accent). The files ship with this plugin (SIL Open Font License, beside them), so nothing
 * loads from Google. A font whose files are missing is not offered.
 *
 * Square Peg is not one of the theme's font slots, so it is also given to the whole site as --font-script.
 *
 * The exact sizes, spacing and colours taken from live (the --hr-* values the site CSS reads) load on every page too.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

final class SL_ESF_Fonts {

	const DIR = 'assets/fonts/hiraste/';

	/** Font id => label, family, fallback stack and file weights. */
	const FONTS = array(
		'merriweather' => array( 'Merriweather', 'Georgia, "Times New Roman", serif', array( 400, 700 ) ),
		'nunito-sans'  => array( 'Nunito Sans', 'system-ui, -apple-system, "Segoe UI", sans-serif', array( 400, 600, 700 ) ),
		'square-peg'   => array( 'Square Peg', 'cursive', array( 400 ) ),
	);

	public function __construct() {
		add_filter( 'blueworx_design_fonts', array( $this, 'add_fonts' ) );
		add_action( 'wp_enqueue_scripts', array( $this, 'script_font' ) );
		add_action( 'enqueue_block_assets', array( $this, 'script_font' ) );
		add_action( 'wp_enqueue_scripts', array( $this, 'tokens' ) );
		add_action( 'enqueue_block_assets', array( $this, 'tokens' ) );
	}

	/** The --hr-* values the site CSS reads, on every page and in the editor. */
	public function tokens(): void {
		wp_enqueue_style( 'sl-esf-hiraste-tokens', SL_ESF_PLUGIN_URL . 'assets/sl-esf-hiraste-tokens.css', array(), SL_ESF_VERSION );
	}

	/**
	 * @param array $fonts The theme's fonts.
	 * @return array
	 */
	public function add_fonts( $fonts ) {
		$fonts = (array) $fonts;
		foreach ( self::available() as $id => $font ) {
			$fonts[ $id ] = $font;
		}
		return $fonts;
	}

	/** Square Peg for the whole site, as --font-script. */
	public function script_font(): void {
		$fonts = self::available();
		if ( ! isset( $fonts['square-peg'] ) ) {
			return;
		}
		$css = sprintf(
			'@font-face{font-family:"Square Peg";font-style:normal;font-weight:400;font-display:swap;src:url("%1$s") format("woff2")}:root{--font-script:%2$s}',
			esc_url_raw( $fonts['square-peg']['files'][400] ),
			$fonts['square-peg']['stack']
		);
		wp_register_style( 'sl-esf-script-font', false, array(), SL_ESF_VERSION );
		wp_enqueue_style( 'sl-esf-script-font' );
		wp_add_inline_style( 'sl-esf-script-font', $css );
	}

	/**
	 * The fonts whose files are all present, in the theme's shape.
	 *
	 * @return array<string,array>
	 */
	public static function available(): array {
		$out = array();
		foreach ( self::FONTS as $id => list( $family, $fallback, $weights ) ) {
			$files = array();
			foreach ( $weights as $weight ) {
				$file = $id . '-' . $weight . '.woff2';
				if ( ! file_exists( SL_ESF_PLUGIN_DIR . self::DIR . $file ) ) {
					continue 2;
				}
				$files[ $weight ] = SL_ESF_PLUGIN_URL . self::DIR . $file;
			}
			$out[ $id ] = array(
				'label'   => $family,
				'family'  => $family,
				'stack'   => '"' . $family . '", ' . $fallback,
				'files'   => $files,
				'licence' => SL_ESF_PLUGIN_URL . self::DIR . 'OFL.txt',
			);
		}
		return $out;
	}
}
