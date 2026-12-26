(function () {
	var dialog = document.querySelector('[data-sl-esf-unit-dialog]');
	if (!dialog) return;

	var body = dialog.querySelector('[data-sl-esf-unit-body]');
	var restBase = dialog.getAttribute('data-sl-esf-rest') || '';
	var opener = null;
	var request = 0;

	function setUnitInUrl(id) {
		var url = new URL(window.location.href);
		if (id) url.searchParams.set('unit_id', String(id));
		else url.searchParams.delete('unit_id');
		window.history.replaceState(window.history.state, '', url);
	}

	function show(text, failed) {
		body.textContent = text;
		body.classList.toggle('is-failed', !!failed);
	}

	function open(id, card) {
		opener = card;
		var mine = ++request;
		dialog.removeAttribute('aria-labelledby');
		dialog.setAttribute('aria-label', dialog.getAttribute('data-label') || 'Unit details');
		show(body.getAttribute('data-loading') || 'Loading…');
		if (!dialog.open) {
			dialog.showModal();
			document.documentElement.classList.add('sl-esf-unit-dialog-open');
		}
		setUnitInUrl(id);

		fetch(restBase + encodeURIComponent(id), { credentials: 'omit', headers: { Accept: 'application/json' } })
			.then(function (res) {
				if (!res.ok) throw new Error('bad status');
				return res.json();
			})
			.then(function (json) {
				if (mine !== request || !json || typeof json.html !== 'string') return;
				body.innerHTML = json.html;
				body.classList.remove('is-failed');
				var title = body.querySelector('h2');
				if (title) {
					dialog.setAttribute('aria-labelledby', title.id);
					dialog.removeAttribute('aria-label');
				}
			})
			.catch(function () {
				if (mine === request) show(body.getAttribute('data-failed') || 'Sorry, this unit could not be loaded.', true);
			});
	}

	// Every way of closing ends here, including Escape.
	dialog.addEventListener('close', function () {
		request++;
		document.documentElement.classList.remove('sl-esf-unit-dialog-open');
		setUnitInUrl(null);
		body.textContent = '';
		if (opener && document.body.contains(opener)) opener.focus();
		opener = null;
	});

	dialog.addEventListener('click', function (e) {
		if (e.target === dialog || e.target.closest('[data-sl-esf-unit-close]')) {
			setUnitInUrl(null);
			dialog.close();
		}
	});

	document.addEventListener('click', function (e) {
		var card = e.target.closest ? e.target.closest('button[data-sl-esf-unit]') : null;
		if (card) open(card.getAttribute('data-sl-esf-unit'), card);
	});

	var wanted = new URL(window.location.href).searchParams.get('unit_id');
	if (wanted) {
		var buttons = document.querySelectorAll('button[data-sl-esf-unit]');
		for (var i = 0; i < buttons.length; i++) {
			if (buttons[i].getAttribute('data-sl-esf-unit') === wanted) {
				open(wanted, buttons[i]);
				break;
			}
		}
	}
})();
