/**
 * Blog cards as masonry, as on live: each card keeps its picture's height and sits right under the card above it.
 *
 * The grid in sl-esf-blog.css is made of 1px rows once this script marks it (sl-esf-blog-masonry); each card is told
 * how many rows its height takes, and the grid packs the cards into the columns in order, left to right. Without the
 * script the cards stay in plain rows, top-aligned.
 */
( function () {
	'use strict';

	var grid = document.querySelector( '.sl-esf-blog .blueworx-posts' );

	if ( ! grid || typeof window.ResizeObserver !== 'function' ) {
		return;
	}

	function place( card ) {
		var height = card.getBoundingClientRect().height;
		card.style.gridRowEnd = 'span ' + Math.max( 1, Math.ceil( height ) );
	}

	var cards = Array.prototype.slice.call( grid.children );
	var observer = new window.ResizeObserver( function ( entries ) {
		entries.forEach( function ( entry ) {
			place( entry.target );
		} );
	} );

	grid.classList.add( 'sl-esf-blog-masonry' );
	cards.forEach( function ( card ) {
		place( card );
		observer.observe( card );
	} );
}() );
