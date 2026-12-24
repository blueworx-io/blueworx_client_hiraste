/**
 * The section blocks in the block editor. Every field is in the right-hand panel, and the preview in
 * the page is drawn by each block's render.php. Plain JavaScript on the React WordPress already
 * loads: no build step.
 *
 * The layout (which sections, in which order, which side the photo is on) is not editable here: only
 * words, images and list items are.
 */
( function () {
	'use strict';

	var el = wp.element.createElement;
	var __ = wp.i18n.__;
	var c = wp.components;
	var be = wp.blockEditor;
	var D = 'blueworx-hiraste-enhancements';

	// A picture kept as a path inside the plugin's images folder (as the starting layout saves it) shows from
	// there; so does a full address into one of the plugin's own pictures saved under another domain, plugins
	// folder or plugin folder name, exactly as the page works it out. A picture chosen from the media library, or
	// from anywhere else, is already a full address and is left alone.
	function imageSrc( u ) {
		var base = ( window.slEsfBlocks && window.slEsfBlocks.imagesUrl ) || '';
		var folders = ( window.slEsfBlocks && window.slEsfBlocks.folders ) || [];
		var bundled = ( window.slEsfBlocks && window.slEsfBlocks.bundled ) || [];
		// The folder is matched without regard to capitals; the picture's own filename must match exactly, as it does on the page.
		var own = /^(?:(?:https?:)?\/\/[^\/]+)?\/(?:[^?#]*\/)?([^\/?#]+)\/assets\/images\/((?:social-responsibility|list-with-us)\/[^\/?#]+)$/i.exec( u );
		if ( own && base && folders.indexOf( own[ 1 ].toLowerCase() ) !== -1 && bundled.indexOf( own[ 2 ] ) !== -1 ) { return base + own[ 2 ]; }
		return /^(https?:)?\/\/|^\//.test( u ) ? u : base + u;
	}

	function text( v ) { return typeof v === 'string' || typeof v === 'number' ? String( v ) : ''; }

	// A list of words in the panel: one text box for each, with move up, move down and remove, and an add button.
	function listControl( o ) {
		var items = Array.isArray( o.items ) ? o.items.map( text ) : [];
		var max = o.max || 0;
		var min = o.min || 0;

		function put( next ) { o.onChange( next ); }
		function change( i, v ) { put( items.map( function ( t, n ) { return n === i ? v : t; } ) ); }
		function move( i, by ) {
			var j = i + by;
			if ( j < 0 || j >= items.length ) { return; }
			var next = items.slice();
			var tmp = next[ i ];
			next[ i ] = next[ j ];
			next[ j ] = tmp;
			put( next );
		}

		var rows = items.map( function ( t, i ) {
			return el(
				'div',
				{ key: i, role: 'group', 'aria-label': o.itemLabel + ' ' + ( i + 1 ), style: { marginBottom: '16px', paddingBottom: '12px', borderBottom: '1px solid #ddd' } },
				el( c.TextareaControl, {
					__nextHasNoMarginBottom: true,
					label: o.itemLabel + ' ' + ( i + 1 ),
					value: t,
					rows: o.rows || 3,
					onChange: function ( v ) { change( i, v ); },
				} ),
				el(
					'div',
					{ style: { display: 'flex', gap: '4px', marginTop: '8px' } },
					el( c.Button, { size: 'small', variant: 'secondary', disabled: i === 0, onClick: function () { move( i, -1 ); } }, __( 'Move up', D ) ),
					el( c.Button, { size: 'small', variant: 'secondary', disabled: i === items.length - 1, onClick: function () { move( i, 1 ); } }, __( 'Move down', D ) ),
					el( c.Button, {
						size: 'small',
						variant: 'tertiary',
						isDestructive: true,
						disabled: items.length <= min,
						onClick: function () { put( items.filter( function ( _, n ) { return n !== i; } ) ); },
					}, __( 'Remove', D ) )
				)
			);
		} );

		var atMax = !! max && items.length >= max;
		rows.push( el( c.Button, { key: 'add', variant: 'primary', disabled: atMax, onClick: function () { put( items.concat( [ '' ] ) ); } }, o.addLabel ) );

		return el.apply( null, [ c.PanelBody, { title: o.label, initialOpen: !! o.open, key: o.key } ].concat( rows ) );
	}

	// Picks an image from the media library. Reports imageId, imageUrl and imageAlt; a newly chosen image
	// brings its own description, never the old image's. Returns the fields; imageControl() puts them in a panel.
	function imageFields( a, set ) {
		return [
			el( be.MediaUploadCheck, null,
				el( be.MediaUpload, {
					allowedTypes: [ 'image' ],
					onSelect: function ( m ) { set( { imageId: m.id, imageUrl: m.url, imageAlt: m.alt || '' } ); },
					render: function ( p ) {
						return el( c.Button, { variant: 'secondary', onClick: p.open }, a.imageUrl ? __( 'Change image', D ) : __( 'Choose image', D ) );
					},
				} )
			),
			a.imageUrl ? el( 'img', { src: imageSrc( a.imageUrl ), alt: '', style: { display: 'block', maxWidth: '100%', margin: '12px 0' } } ) : null,
			el( c.TextControl, {
				__nextHasNoMarginBottom: true,
				label: __( 'Image description (alt text)', D ),
				help: __( 'Say what the photo shows. Leave empty only if it is purely decoration.', D ),
				value: a.imageAlt || '',
				onChange: function ( v ) { set( { imageAlt: v } ); },
			} )
		];
	}

	function imageControl( a, set ) {
		return el.apply( null, [ c.PanelBody, { title: __( 'Image', D ), initialOpen: false, key: 'image' } ].concat( imageFields( a, set ) ) );
	}

	// A panel of plain text boxes, each bound to one attribute: [ { key, label, multiline } ].
	function fieldsPanel( a, set, fields ) {
		return el(
			c.PanelBody,
			{ title: __( 'Words', D ), initialOpen: true, key: 'words' },
			fields.map( function ( f ) {
				var Field = f.multiline ? c.TextareaControl : c.TextControl;
				return el( Field, {
					key: f.key,
					__nextHasNoMarginBottom: true,
					label: f.label,
					value: text( a[ f.key ] ),
					onChange: function ( v ) { var n = {}; n[ f.key ] = v; set( n ); },
				} );
			} )
		);
	}

	function paragraphs( a, set ) {
		return listControl( {
			key: 'paragraphs',
			label: __( 'Paragraphs', D ),
			itemLabel: __( 'Paragraph', D ),
			addLabel: __( 'Add paragraph', D ),
			items: a.paragraphs,
			max: 8,
			open: true,
			onChange: function ( v ) { set( { paragraphs: v } ); },
		} );
	}

	// A section whose preview is drawn by its render.php, with every field in the panel.
	function serverBlock( name, panels ) {
		wp.blocks.registerBlockType( name, {
			edit: function ( props ) {
				var blockProps = be.useBlockProps();
				return el(
					wp.element.Fragment,
					null,
					el.apply( null, [ be.InspectorControls, null ].concat( panels( props.attributes, props.setAttributes ) ) ),
					el( 'div', blockProps, el( wp.serverSideRender, { block: name, attributes: props.attributes, httpMethod: 'POST' } ) )
				);
			},
			// Nothing is saved but the attributes: render.php draws the section.
			save: function () { return null; },
		} );
	}

	serverBlock( 'hiraste/section-hero', function ( a, set ) {
		return [
			fieldsPanel( a, set, [ { key: 'title', label: __( 'Page title', D ) } ] ),
			imageControl( a, set ),
		];
	} );

	serverBlock( 'hiraste/section-intro', function ( a, set ) {
		return [
			fieldsPanel( a, set, [
				{ key: 'eyebrow', label: __( 'Label', D ) },
				{ key: 'heading', label: __( 'Heading', D ), multiline: true },
				{ key: 'lead', label: __( 'Bold closing line', D ), multiline: true },
				{ key: 'signoff', label: __( 'Sign-off (handwritten, optional)', D ) },
			] ),
			paragraphs( a, set ),
		];
	} );

	serverBlock( 'hiraste/section-photo', function ( a, set ) {
		return [ imageControl( a, set ) ];
	} );

	serverBlock( 'hiraste/section-feature', function ( a, set ) {
		return [
			fieldsPanel( a, set, [
				{ key: 'eyebrow', label: __( 'Label', D ) },
				{ key: 'heading', label: __( 'Heading', D ), multiline: true },
				{ key: 'highlight', label: __( 'Bold sentence after the paragraphs (optional)', D ), multiline: true },
				{ key: 'listLabel', label: __( 'Bold line above the list', D ) },
			] ),
			paragraphs( a, set ),
			listControl( {
				key: 'bullets',
				label: __( 'List', D ),
				itemLabel: __( 'List item', D ),
				addLabel: __( 'Add list item', D ),
				items: a.bullets,
				max: 8,
				rows: 2,
				onChange: function ( v ) { set( { bullets: v } ); },
			} ),
			imageControl( a, set ),
		];
	} );

	// The two photo cards: each one's words, address and picture. The cards themselves are fixed.
	serverBlock( 'hiraste/section-cards', function ( a, set ) {
		var cards = Array.isArray( a.cards ) ? a.cards : [];
		function change( i, patch ) {
			set( { cards: cards.map( function ( card, n ) { return n === i ? Object.assign( {}, card, patch ) : card; } ) } );
		}
		return cards.map( function ( card, i ) {
			return el.apply( null, [
				c.PanelBody,
				{ title: __( 'Card', D ) + ' ' + ( i + 1 ) + ( card.label ? ': ' + card.label : '' ), initialOpen: 0 === i, key: i },
				el( c.TextControl, {
					__nextHasNoMarginBottom: true,
					label: __( 'Words under the photo', D ),
					value: text( card.label ),
					onChange: function ( v ) { change( i, { label: v } ); },
				} ),
				el( c.TextControl, {
					__nextHasNoMarginBottom: true,
					label: __( 'Link address', D ),
					type: 'url',
					value: text( card.url ),
					onChange: function ( v ) { change( i, { url: v } ); },
				} ),
			].concat( imageFields( card, function ( patch ) { change( i, patch ); } ) ) );
		} );
	} );

	// The three points: each one's title and words. The three points themselves are fixed.
	serverBlock( 'hiraste/section-criteria', function ( a, set ) {
		var items = Array.isArray( a.items ) ? a.items : [];
		function change( i, patch ) {
			set( { items: items.map( function ( item, n ) { return n === i ? Object.assign( {}, item, patch ) : item; } ) } );
		}
		return [
			fieldsPanel( a, set, [
				{ key: 'heading', label: __( 'Heading', D ), multiline: true },
				{ key: 'closing', label: __( 'Closing line', D ), multiline: true },
				{ key: 'signoff', label: __( 'Sign-off (handwritten, optional)', D ) },
			] ),
		].concat( items.map( function ( item, i ) {
			return el(
				c.PanelBody,
				{ title: __( 'Point', D ) + ' ' + ( i + 1 ) + ( item.title ? ': ' + item.title : '' ), initialOpen: 0 === i, key: 'item' + i },
				el( c.TextControl, {
					__nextHasNoMarginBottom: true,
					label: __( 'Title', D ),
					value: text( item.title ),
					onChange: function ( v ) { change( i, { title: v } ); },
				} ),
				el( c.TextareaControl, {
					__nextHasNoMarginBottom: true,
					label: __( 'Words', D ),
					rows: 5,
					value: text( item.body ),
					onChange: function ( v ) { change( i, { body: v } ); },
				} )
			);
		} ) );
	} );

	// The enquiry form's heading and the words above it. The form itself is a SureForms form.
	serverBlock( 'hiraste/section-form', function ( a, set ) {
		return [
			fieldsPanel( a, set, [
				{ key: 'heading', label: __( 'Heading', D ), multiline: true },
				{ key: 'intro', label: __( 'Words above the form', D ), multiline: true },
			] ),
		];
	} );
	// A panel of settings for the property blocks: a number, a choice or some words each.
	function settingsPanel( a, set, fields ) {
		return el(
			c.PanelBody,
			{ title: __( 'Settings', D ), initialOpen: true, key: 'settings' },
			fields.map( function ( f ) {
				var props = { key: f.key, __nextHasNoMarginBottom: true, label: f.label, onChange: function ( v ) { var n = {}; n[ f.key ] = f.number ? Number( v ) : v; set( n ); } };
				if ( f.toggle ) {
					return el( c.ToggleControl, { key: f.key, __nextHasNoMarginBottom: true, label: f.label, checked: !! a[ f.key ], onChange: function ( v ) { var n = {}; n[ f.key ] = !! v; set( n ); } } );
				}
				if ( f.options ) {
					return el( c.SelectControl, Object.assign( props, { value: String( a[ f.key ] ), options: f.options } ) );
				}
				return el( c.TextControl, Object.assign( props, f.number ? { type: 'number', min: f.min, max: f.max, value: a[ f.key ] } : { value: text( a[ f.key ] ) } ) );
			} )
		);
	}

	// The search and listing results, drawn by the server from the page's own address.
	serverBlock( 'hiraste/property-results', function ( a, set ) {
		return [
			settingsPanel( a, set, [
				{ key: 'perPage', label: __( 'Properties on a page', D ), number: true, min: 1, max: 48 },
				{ key: 'columns', label: __( 'Columns', D ), number: true, min: 1, max: 4 },
				{ key: 'order', label: __( 'Order', D ), options: [ { value: 'shuffle', label: __( 'Shuffled for each visit', D ) }, { value: 'newest', label: __( 'Newest first', D ) } ] },
				{ key: 'emptyMessage', label: __( 'Words when nothing is found', D ) },
			] ),
		];
	} );

	// Other properties in the same destination or collection. Shown on a property page; empty elsewhere.
	serverBlock( 'hiraste/related-properties', function ( a, set ) {
		return [
			settingsPanel( a, set, [
				{ key: 'heading', label: __( 'Heading', D ) },
				{ key: 'count', label: __( 'How many', D ), number: true, min: 1, max: 12 },
				{ key: 'columns', label: __( 'Columns', D ), number: true, min: 1, max: 4 },
			] ),
		];
	} );
	// The property search form: its words and limits. The form itself is drawn by the server.
	serverBlock( 'hiraste/search-form', function ( a, set ) {
		return [
			settingsPanel( a, set, [
				{ key: 'placeholder', label: __( 'Words in the Where box', D ) },
				{ key: 'buttonLabel', label: __( 'Search button', D ) },
				{ key: 'maxUnits', label: __( 'Most units to choose from', D ), number: true, min: 1, max: 20 },
				{ key: 'defaultUnits', label: __( 'Units chosen to begin with', D ), number: true, min: 0, max: 10 },
				{ key: 'defaultGuests', label: __( 'Guests chosen to begin with', D ), number: true, min: 0, max: 50 },
				{ key: 'advancedLabel', label: __( 'Advanced search button', D ) },
				{ key: 'action', label: __( 'Page the search goes to', D ) },
			] ),
		];
	} );
	// The amenities of the property being shown, with their pictures.
	serverBlock( 'hiraste/property-amenities', function ( a, set ) {
		return [
			settingsPanel( a, set, [
				{ key: 'limit', label: __( 'Most to show (0 shows all)', D ), number: true, min: 0, max: 100 },
				{ key: 'columns', label: __( 'Columns', D ), number: true, min: 1, max: 6 },
				{ key: 'moreLink', label: __( 'Link for the rest (an anchor such as #amenities)', D ) },
				{ key: 'moreLabel', label: __( 'Words for that link', D ) },
			] ),
		];
	} );
	// The units and reviews linked to the property being shown, as a grid or a carousel.
	[ 'property-units', 'property-reviews' ].forEach( function ( name ) {
		serverBlock( 'hiraste/' + name, function ( a, set ) {
			return [
				settingsPanel( a, set, [
					{ key: 'layout', label: __( 'Layout', D ), options: [ { value: 'grid', label: __( 'Grid', D ) }, { value: 'carousel', label: __( 'Carousel', D ) } ] },
					{ key: 'columns', label: __( 'Columns', D ), number: true, min: 1, max: 4 },
				] ),
			];
		} );
	} );
	// The visitor's saved properties. No settings: it is drawn by the server.
	serverBlock( 'hiraste/favourites', function () { return []; } );
	// The destinations or collections that have properties, as a grid or a carousel.
	serverBlock( 'hiraste/term-grid', function ( a, set ) {
		return [
			settingsPanel( a, set, [
				{ key: 'taxonomy', label: __( 'Show', D ), options: [ { value: 'destinations', label: __( 'Destinations', D ) }, { value: 'collections', label: __( 'Collections', D ) } ] },
				{ key: 'layout', label: __( 'Layout', D ), options: [ { value: 'grid', label: __( 'Grid', D ) }, { value: 'carousel', label: __( 'Carousel', D ) } ] },
				{ key: 'count', label: __( 'How many (a grid shows this many before Load More)', D ), number: true, min: 1, max: 50 },
				{ key: 'columns', label: __( 'Columns', D ), number: true, min: 1, max: 5 },
				{ key: 'autoplay', label: __( 'Carousel scrolls by itself every (seconds, 0 for never)', D ), number: true, min: 0, max: 60 },
				{ key: 'showDescription', label: __( 'Show the short description', D ), toggle: true },
				{ key: 'buttonLabel', label: __( 'Button words', D ) },
			] ),
		];
	} );
}() );
