<?php
/**
 * What the property, unit and review edit screens show: their tabs, panels and field labels.
 *
 * Kept apart from SL_ESF_Editors, which reads and writes the values, so the layout can change without touching how
 * anything is saved.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

/**
 * The edit screens' layout.
 */
final class SL_ESF_Editor_Layout {

	/**
	 * Each screen's tabs: tab id => [ label, panels ], panel id => [ eyebrow, title, note, field names ].
	 * "title" is the post's own title; every other name is a field in SL_ESF_Fields::MAP.
	 */
	const LAYOUT = array(
		'property' => array(
			'general'    => array( 'General', array(
				'basics'      => array( 'Property page · Header', 'Basics', 'The name and the lines under it.', array( 'title', 'tagline', 'location', 'pricing_overview', 'booking_link' ) ),
				'about'       => array( 'Property page · About', 'Description', 'The short version shows on cards, the long one on the page.', array( 'short_description', 'description' ) ),
				'gallery'     => array( 'Property page · Gallery', 'Gallery', 'Pictures show in this order. Use Move up and Move down to change it.', array( 'image_gallery' ) ),
			) ),
			'stay'       => array( 'Plan your stay', array(
				'stay_intro'  => array( 'Plan your stay', 'Your stay', '', array( 'stay_details' ) ),
				'rooms'       => array( 'Plan your stay', 'Rooms', '', array( 'room_image', 'room_description' ) ),
				'activities'  => array( 'Plan your stay', 'Activities', '', array( 'activity_image', 'activity_description' ) ),
				'surrounding' => array( 'Plan your stay', 'Location', '', array( 'location_image', 'location_description' ) ),
			) ),
			'directions' => array( 'Directions', array(
				'getting_there' => array( 'Property page · Directions', 'Getting there', '', array( 'google_map_link', 'road_details', 'rail_description', 'air_details' ) ),
			) ),
			'guests'     => array( 'Guest data', array(
				'capacity'    => array( 'Search · Filters', 'Capacity', 'Used by the search filters and the figures on the page.', array( 'total_units', 'total_guests', 'total_bedrooms' ) ),
			) ),
			'team'       => array( 'Team', array(
				'team_panel'  => array( 'Property page · Team', 'The team', '', array( 'team_image', 'team_description' ) ),
			) ),
			'links'      => array( 'Units and reviews', array(
				'units'       => array( 'Property page · Units', 'Units', 'Ticking a unit here also sets the unit\'s property.', array( 'property_has_units', 'select_units' ) ),
				'reviews'     => array( 'Property page · Reviews', 'Reviews', '', array( 'property_has_reviews', 'select_reviews' ) ),
			) ),
		),
		'unit'     => array(
			'general' => array( 'General', array(
				'basics'  => array( 'Unit', 'Basics', 'Choosing a property here also lists the unit on that property.', array( 'title', 'unit_property', 'unit_description' ) ),
				'gallery' => array( 'Unit · Gallery', 'Gallery', 'Pictures show in this order.', array( 'unit_gallery' ) ),
			) ),
			'guests'  => array( 'Guest data', array(
				'capacity' => array( 'Search · Filters', 'Capacity', 'Used by the search filters.', array( 'total_rooms', 'total_guests', 'total_bedrooms', 'total_bathrooms' ) ),
			) ),
		),
		'review'   => array(
			'details' => array( 'Details', array(
				'review_panel' => array( 'Review', 'The review', '', array( 'title', 'first_name', 'last_name', 'location', 'review_copy' ) ),
			) ),
		),
	);

	const LABELS = array(
		'title'                => 'Name',
		'google_map_link'      => 'Google Maps link',
		'road_details'         => 'By road',
		'rail_description'     => 'By rail',
		'air_details'          => 'By air',
		'image_gallery'        => 'Pictures',
		'tagline'              => 'Tagline',
		'location'             => 'Location',
		'booking_link'         => 'Booking link',
		'pricing_overview'     => 'Pricing overview',
		'short_description'    => 'Short description',
		'description'          => 'Description',
		'total_units'          => 'Units',
		'total_guests'         => 'Guests',
		'total_bedrooms'       => 'Bedrooms',
		'stay_details'         => 'Stay details',
		'room_image'           => 'Rooms picture',
		'room_description'     => 'Rooms',
		'activity_image'       => 'Activities picture',
		'activity_description' => 'Activities',
		'location_image'       => 'Location picture',
		'location_description' => 'Location',
		'property_has_reviews' => 'Show reviews',
		'select_reviews'       => 'Reviews',
		'team_image'           => 'Team picture',
		'team_description'     => 'About the team',
		'property_has_units'   => 'Show units',
		'select_units'         => 'Units',
		'unit_property'        => 'Property',
		'unit_description'     => 'Description',
		'unit_gallery'         => 'Pictures',
		'total_rooms'          => 'Rooms',
		'total_bathrooms'      => 'Bathrooms',
		'review_copy'          => 'Review',
		'first_name'           => 'First name',
		'last_name'            => 'Last name',
	);
}
