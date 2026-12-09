<?php
/**
 * The Social Responsibility page: every section, with the wording and sizes from the approved design
 * (Figma file OWDHiiWviwy7Bx4MsV6kLz, page "5.10 · Social Responsibility", node 8:5366).
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

// Saved as a path inside the plugin's images folder, not a full address: the sections work out the address
// when they draw, so the page still works if the site's address or the plugin's folder name changes.
$sl_images = 'social-responsibility/';
$sl_list   = 'What this means in practice:';

return SL_ESF_Blocks::block_markup(
	'hiraste/section-hero',
	array(
		'title'    => 'Social Responsibility',
		'imageUrl' => $sl_images . 'hero.jpg',
		'imageAlt' => 'White chalk cliffs above a turquoise bay, with a walker in a red jacket on the clifftop',
		// The design shows the top of the photo: sky, clifftop and sea.
		'imagePosition' => '50% 7%',
	)
) . "\n\n" . SL_ESF_Blocks::block_markup(
	'hiraste/section-intro',
	array(
		'eyebrow'    => 'People. Places. Planet.',
		'heading'    => 'Good stays should do good things.',
		'paragraphs' => array(
			'At Hirasté, we believe that where we stay matters. Not just because of the memories we make while we\'re there, but because of the people, communities and places that make those experiences possible.',
			'We\'re in the business of bringing people together. And we think that comes with a responsibility to be thoughtful about the impact we have along the way.',
			'We\'re not pretending to have all the answers, or that travel comes without an environmental footprint. But we do believe that small, considered choices can make a difference.',
		),
		'lead'       => 'Our approach is centred on three things: People, Places and Planet.',
	)
) . "\n\n" . SL_ESF_Blocks::block_markup(
	'hiraste/section-photo',
	array(
		'imageUrl' => $sl_images . 'wide.jpg',
		'imageAlt' => 'A stone lodge among trees at the end of a wooden jetty on a calm lake',
		// The design has a short gap, not an orange line, between the intro and this photo.
		'line'     => false,
	)
) . "\n\n" . SL_ESF_Blocks::block_markup(
	'hiraste/section-feature',
	array(
		'eyebrow'     => 'People',
		'heading'     => 'Supporting the people behind the places.',
		'paragraphs'  => array(
			'Behind every great stay is someone who has put time, care and often a considerable amount of hard work into creating it.',
			'We want to champion independent accommodation owners and the people behind their businesses. By helping guests discover independently owned places to stay, we hope to support the people who make unique group experiences possible.',
			'We\'re also passionate about the connections that travel creates. Bringing generations together, celebrating milestones, catching up with old friends or simply making time for one another. These moments matter, and we\'re proud to play a small part in making them happen.',
		),
		'listLabel'   => $sl_list,
		'bullets'     => array(
			'Championing independently owned and operated accommodation.',
			'Helping smaller, independent businesses reach new audiences.',
			'Building genuine relationships with the owners and businesses in our community.',
		),
		'imageUrl'    => $sl_images . 'people.jpg',
		'imageAlt'    => 'Three generations of a family walking along a beach together',
		'photoSide'   => 'left',
		'photoHeight' => 442,
	)
) . "\n\n" . SL_ESF_Blocks::block_markup(
	'hiraste/section-feature',
	array(
		'eyebrow'     => 'Places',
		'heading'     => 'Celebrating the places that make a stay special.',
		'paragraphs'  => array(
			'From countryside retreats and coastal hideaways to characterful properties in the heart of local communities, the places we visit are a big part of the experience.',
			'We believe in celebrating what makes each destination special, encouraging people to explore beyond the obvious and appreciate the communities and character that make somewhere worth visiting.',
		),
		'highlight'   => 'The best places to visit are also the places worth looking after.',
		'listLabel'   => $sl_list,
		'bullets'     => array(
			'Showcasing properties with a genuine sense of place and connection to their surroundings.',
			'Encouraging guests to explore local culture, attractions and experiences.',
			'Sharing ideas and inspiration that help people discover more of the places they visit.',
		),
		'imageUrl'    => $sl_images . 'places.jpg',
		'imageAlt'    => 'People relaxing in colourful striped deckchairs on a pebble beach, looking out to sea',
		'photoSide'   => 'right',
		'band'        => true,
		'photoHeight' => 416,
	)
) . "\n\n" . SL_ESF_Blocks::block_markup(
	'hiraste/section-feature',
	array(
		'eyebrow'     => 'Planet',
		'heading'     => 'Making better choices, one stay at a time.',
		'paragraphs'  => array(
			'We know travel has an environmental impact. We also know that making more responsible choices isn\'t always straightforward.',
			'We don\'t believe in making grand promises or expecting perfection. Instead, we\'re interested in the practical things that can make a difference, and in recognising the accommodation owners who are already making thoughtful choices.',
		),
		'listLabel'   => $sl_list,
		'bullets'     => array(
			'Highlighting properties making thoughtful efforts to reduce energy and water consumption.',
			'Championing practical approaches to waste, recycling and reducing single-use plastics.',
			'Encouraging guests and property owners to be mindful of their environmental impact.',
		),
		'imageUrl'    => $sl_images . 'planet.jpg',
		'imageAlt'    => 'A family holding hands as they cross a shallow river on stepping stones',
		'photoSide'   => 'left',
		'photoHeight' => 400,
	)
) . "\n\n" . SL_ESF_Blocks::block_markup(
	'hiraste/section-intro',
	array(
		'eyebrow'    => 'Looking ahead',
		'heading'    => 'Hirasté is still growing, and we see that as an opportunity.',
		'paragraphs' => array(
			'As our community of properties and guests expands, so does our potential to make a difference. We want to use our platform to share good ideas, celebrate businesses doing things differently and make it easier for guests to make more considered choices about where they stay.',
			'Over time, we\'d love to do more: find new ways to support independent businesses, encourage more responsible practices across our community and make thoughtful travel choices a more natural part of the experience.',
			'We don\'t have all the answers, and we\'re not going to pretend we do. But we can make thoughtful decisions, be honest about where we are and keep looking for ways to do better.',
		),
		'lead'       => 'Because we believe the best stays leave you with wonderful memories. And we\'d like them to leave something positive behind, too.',
		'signoff'    => 'Emma and the Hirasté Team xx',
	)
) . "\n\n" . SL_ESF_Blocks::block_markup(
	'hiraste/section-cards',
	array(
		'cards' => array(
			array(
				'label'    => 'Destinations',
				'url'      => '/destinations/',
				'imageUrl' => $sl_images . 'destinations.jpg',
				// The label already names the link, so the picture is decoration.
				'imageAlt' => '',
			),
			array(
				'label'    => 'Collections',
				'url'      => '/collections/',
				'imageUrl' => $sl_images . 'collections.jpg',
				'imageAlt' => '',
			),
		),
	)
);
