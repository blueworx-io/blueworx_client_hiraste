<?php
/**
 * The List With Us page: every section, with the wording and sizes from the approved design
 * (Figma file OWDHiiWviwy7Bx4MsV6kLz, page "5.11 · List With Us", node 8:5494), using Emma's copy.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

// Saved as a path inside the plugin's images folder, not a full address: the sections work out the address
// when they draw, so the page still works if the site's address or the plugin's folder name changes.
$sl_images = 'list-with-us/';
$sl_shared = 'social-responsibility/';

return SL_ESF_Blocks::block_markup(
	'hiraste/section-hero',
	array(
		'title'    => 'List With Us',
		'imageUrl' => $sl_images . 'hero.jpg',
		'imageAlt' => 'The ruins of a castle on a green headland beside a loch at sunset',
		// The design shows the whole castle tower, the hills and the sky.
		'imagePosition' => '50% 25%',
	)
) . "\n\n" . SL_ESF_Blocks::block_markup(
	'hiraste/section-intro',
	array(
		'eyebrow'    => 'List With Us',
		'heading'    => 'Great places deserve to be discovered.',
		'paragraphs' => array(
			'Do you have a brilliant place for people to get together? We\'d love to hear from you.',
			'At Hirasté, we\'re bringing together a handpicked collection of independent places to stay, from big country houses and coastal escapes to unique retreats made for getting everyone under one roof.',
		),
	)
) . "\n\n" . SL_ESF_Blocks::block_markup(
	'hiraste/section-photo',
	array(
		'imageUrl' => $sl_images . 'wide.jpg',
		'imageAlt' => 'An aerial view of timber holiday lodges around a lake at sunrise',
	)
) . "\n\n" . SL_ESF_Blocks::block_markup(
	'hiraste/section-criteria',
	array(
		'heading' => 'So, what makes a great Hirasté property? We\'re glad you asked!',
		'items'   => array(
			array(
				'title' => 'Room for everyone',
				'body'  => 'We love places that bring people together, so we\'re looking for properties that sleep at least 8 guests. Bigger groups? Even better!',
			),
			array(
				'title' => 'A little something extra',
				'body'  => 'We love properties that go beyond just somewhere to sleep. From swimming pools and playgrounds for family getaways to hot tubs, games rooms, spas and restaurants for weekends with friends, we\'re looking for places with great facilities that make a stay even more special.',
			),
			array(
				'title' => 'Somewhere we\'d love to stay',
				'body'  => 'This one\'s a little harder to define. Maybe it\'s a beautiful setting, bags of character, thoughtful details or simply that feeling you get when you walk through the door. Whatever it is, we love places with personality.',
			),
		),
		'closing' => 'These aren\'t boxes to tick. We\'re interested in places that stand out, and we\'re always happy to be surprised.',
		'signoff' => 'Emma and the Hirasté Team xx',
	)
) . "\n\n" . SL_ESF_Blocks::block_markup(
	'hiraste/section-form',
	array(
		'heading' => 'Think your place might be a good fit?',
		'intro'   => 'Tell us a little about it using the form below. We\'d love to take a look!',
	)
) . "\n\n" . SL_ESF_Blocks::block_markup(
	'hiraste/section-cards',
	array(
		'cards' => array(
			array(
				'label'    => 'Destinations',
				'url'      => '/destinations/',
				'imageUrl' => $sl_shared . 'destinations.jpg',
				// The label already names the link, so the picture is decoration.
				'imageAlt' => '',
			),
			array(
				'label'    => 'Collections',
				'url'      => '/collections/',
				'imageUrl' => $sl_shared . 'collections.jpg',
				'imageAlt' => '',
			),
		),
	)
);
