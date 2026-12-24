(function () {
	var config = window.slEsfFavourites || {};

	function toggle(button) {
		if (button.classList.contains('is-loading')) return;

		if (!config.loggedIn) {
			// While the old portal is active, keep the old notice.
			if (!config.sendToSignIn) { // localized booleans arrive as "1" or ""
				alert(config.loginNotice || 'Please log in to save favourites.');
				return;
			}
			// Sign in, then come back to this page. The address is added here, not in PHP, so cached pages work.
			var base = config.loginUrl || '/wp-login.php';
			window.location.href = base + (base.indexOf('?') === -1 ? '?' : '&') + 'redirect_to=' + encodeURIComponent(window.location.href);
			return;
		}

		button.classList.add('is-loading');

		var formData = new FormData();
		formData.append('action', config.action || 'sl_toggle_favourite');
		formData.append('post_id', button.getAttribute('data-post-id'));
		formData.append('nonce', button.getAttribute('data-nonce'));

		fetch(config.ajaxUrl, { method: 'POST', body: formData, credentials: 'same-origin' })
			.then(function (response) { return response.json(); })
			.then(function (result) {
				button.classList.remove('is-loading');

				if (!result.success) {
					if (result.data && result.data.message) alert(result.data.message);
					return;
				}

				button.classList.toggle('is-active', !!result.data.is_favourited);
				button.setAttribute('aria-pressed', result.data.is_favourited ? 'true' : 'false');

				// In the saved list, turning a heart off takes the card out; the last one shows the empty message.
				var list = button.closest('[data-sl-favourites]');
				if (list && !result.data.is_favourited) {
					var item = button.closest('.sl-esf-results__item') || button.closest('.sl-esf-card');
					if (item) item.remove();
					if (!list.querySelector('.sl-esf-card')) {
						var grid = list.querySelector('.sl-esf-results__grid');
						if (grid) grid.remove();
						var empty = list.querySelector('.sl-esf-favourites__empty');
						if (empty) empty.hidden = false;
					}
				}
			})
			.catch(function () {
				button.classList.remove('is-loading');
				alert(config.errorNotice || 'Something went wrong.');
			});
	}

	// Delegated so buttons rendered later (Elementor loops, popups, AJAX pagination) still work.
	document.addEventListener('click', function (event) {
		var button = event.target.closest('.sl-favourite-btn');
		if (button) toggle(button);
	});
})();
