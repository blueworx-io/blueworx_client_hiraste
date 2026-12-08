(function(){
	// Give each search its own shuffled order, as the Advanced Search form does.
	function shuffleOnSubmit(form){
		form.addEventListener('submit', function(){
			let input = form.querySelector('input[name="shuffle"]');
			if (!input) {
				input = document.createElement('input');
				input.type = 'hidden';
				input.name = 'shuffle';
				form.appendChild(input);
			}
			input.value = String(Math.floor(Math.random() * 999999) + 1);
		});
	}

	// The round search button and the popup it opens. The browser's own modal dialog keeps focus
	// inside the popup and closes it on Escape; this adds the rest.
	function popup(){
		const button = document.querySelector('[data-sl-esf-search-open]');
		const dialog = document.getElementById('sl-esf-search-pop');
		// A browser without modal dialogs keeps the button hidden rather than show one that does nothing.
		if (!button || !dialog || typeof dialog.showModal !== 'function') return;

		const root = document.documentElement;
		const input = dialog.querySelector('.sl-esf-site-search__input');
		let pressedOnBackdrop = false;

		function open(){
			if (dialog.open) return;
			dialog.showModal();
			root.classList.add('sl-esf-search-is-open');
			button.setAttribute('aria-expanded', 'true');
			if (input) {
				input.focus();
				input.select();
			}
		}

		button.addEventListener('click', open);
		dialog.querySelector('[data-sl-esf-search-close]').addEventListener('click', function(){ dialog.close(); });

		// Closed by any means (Escape, the close button, a click outside): let the page scroll and go back to the button.
		dialog.addEventListener('close', function(){
			root.classList.remove('sl-esf-search-is-open');
			button.setAttribute('aria-expanded', 'false');
			button.focus();
		});

		// The panel fills the dialog, so a click on the dialog itself is a click on the dimmed page around it.
		// Only a click that starts and ends there closes it, not one that starts by selecting text in the box.
		dialog.addEventListener('pointerdown', function(e){ pressedOnBackdrop = e.target === dialog; });
		dialog.addEventListener('click', function(e){
			if (pressedOnBackdrop && e.target === dialog) dialog.close();
			pressedOnBackdrop = false;
		});

		// Coming back to the page with the browser's Back button: start with the popup closed.
		window.addEventListener('pageshow', function(e){
			if (e.persisted && dialog.open) dialog.close();
		});

		button.hidden = false;
	}

	function init(){
		Array.prototype.slice.call(document.querySelectorAll('form[data-sl-esf-site-search]')).forEach(shuffleOnSubmit);
		popup();
	}

	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
