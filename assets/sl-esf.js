
(function(){
	function clamp(n, min, max){
		n = parseInt(n, 10);
		if (Number.isNaN(n)) n = min;
		return Math.min(max, Math.max(min, n));
	}

	function qs(root, sel){ return root.querySelector(sel); }
	function qsa(root, sel){ return Array.prototype.slice.call(root.querySelectorAll(sel)); }

	function initOne(root){
		const maxUnits = clamp(root.getAttribute('data-max-units'), 1, 20);
		const defaultUnits = clamp(root.getAttribute('data-default-units'), 0, maxUnits);

		const advancedToggle = qs(root, '.sl-esf__advanced-toggle');
		const advancedPanel = qs(root, '.sl-esf__advanced-panel');
		const metaEl = qs(root, '[data-sl-esf-advanced-meta]');
		const unitsWrap = qs(root, '[data-sl-esf-units]');
		const addUnitBtn = qs(root, '[data-sl-esf-add-unit]');
		const unitBoxesInput = qs(root, '[data-sl-esf-unit-boxes]');
		const unitTemplate = qs(root, '[data-sl-esf-unit-template]');
		const form = qs(root, 'form');

		function setAdvanced(open){
			advancedToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
			if (open) advancedPanel.removeAttribute('hidden');
			else advancedPanel.setAttribute('hidden', '');
		}

		advancedToggle.addEventListener('click', function(){
			const isOpen = advancedToggle.getAttribute('aria-expanded') === 'true';
			setAdvanced(!isOpen);
		});

		function updateUnitNumbers(){
			qsa(unitsWrap, '[data-sl-esf-unit]').forEach(function(unitEl, idx){
				const numEl = qs(unitEl, '[data-sl-esf-unit-number]');
				if (numEl) numEl.textContent = String(idx + 1);
			});
		}

		function serializeUnits(){
			const parts = qsa(unitsWrap, '[data-sl-esf-unit]').map(function(unitEl){
				const sleeps = qs(unitEl, '[data-sl-esf-counter="sleeps"] [data-sl-esf-value]');
				const beds = qs(unitEl, '[data-sl-esf-counter="bedrooms"] [data-sl-esf-value]');
				return (sleeps ? sleeps.textContent : '0') + ',' + (beds ? beds.textContent : '0');
			});
			unitBoxesInput.value = parts.map(p => p + '/').join(' ');
		}

		function updateMeta(){
			const checked = qsa(root, '.sl-esf__advanced-panel input[type="checkbox"]:checked').length;
			const unitCount = qsa(unitsWrap, '[data-sl-esf-unit]').length;
			const filters = checked + (unitCount > 0 ? 1 : 0);
			metaEl.textContent = filters + (filters === 1 ? ' filter set' : ' filters set');
		}

		function bindCounter(unitEl){
			qsa(unitEl, '[data-sl-esf-counter]').forEach(function(counter){
				const valueEl = qs(counter, '[data-sl-esf-value]');
				const min = clamp(valueEl.getAttribute('data-min'), 0, 999);
				const max = clamp(valueEl.getAttribute('data-max'), min, 999);

				counter.addEventListener('click', function(e){
					const minus = e.target.closest('[data-sl-esf-minus]');
					const plus = e.target.closest('[data-sl-esf-plus]');
					if (!minus && !plus) return;

					const cur = clamp(valueEl.textContent, min, max);
					const next = clamp(cur + (plus ? 1 : -1), min, max);
					valueEl.textContent = String(next);
					serializeUnits();
					updateMeta();
				});
			});
		}

		const unitsSelect = qs(root, 'select[name="units"]');

		function syncUnitsSelect(){
			if (!unitsSelect) return;
			const count = qsa(unitsWrap, '[data-sl-esf-unit]').length;
			unitsSelect.value = count ? String(count) : '';
		}

		function addUnit(skipSelectSync){
			const current = qsa(unitsWrap, '[data-sl-esf-unit]').length;
			if (current >= maxUnits) return;

			const frag = document.createElement('div');
			frag.innerHTML = unitTemplate.innerHTML.trim();
			const unitEl = frag.firstElementChild;

			qs(unitEl, '[data-sl-esf-remove-unit]').addEventListener('click', function(){
				unitEl.remove();
				updateUnitNumbers();
				serializeUnits();
				updateMeta();
				syncUnitsSelect();
			});

			bindCounter(unitEl);
			unitsWrap.appendChild(unitEl);

			updateUnitNumbers();
			serializeUnits();
			updateMeta();
			if (!skipSelectSync) syncUnitsSelect();
		}

		function removeLastUnit(skipSelectSync){
			const units = qsa(unitsWrap, '[data-sl-esf-unit]');
			const last = units[units.length - 1];
			if (!last) return;
			last.remove();
			updateUnitNumbers();
			serializeUnits();
			updateMeta();
			if (!skipSelectSync) syncUnitsSelect();
		}

		function syncDynamicUnitsToSelect(){
			if (!unitsSelect) return;

			const raw = unitsSelect.value;
			let current = qsa(unitsWrap, '[data-sl-esf-unit]').length;

			if (raw === '') {
				while (current > 0) {
					removeLastUnit(true);
					current--;
				}
				serializeUnits();
				updateMeta();
				syncUnitsSelect();
				return;
			}

			const target = clamp(raw, 1, maxUnits);

			while (current < target) {
				addUnit(true);
				current++;
			}
			while (current > target) {
				removeLastUnit(true);
				current--;
			}

			serializeUnits();
			updateMeta();
			syncUnitsSelect();
		}

		addUnitBtn.addEventListener('click', function(){
			addUnit();
		});
		if (unitsSelect) {
			unitsSelect.addEventListener('change', syncDynamicUnitsToSelect);
		}

		// Any checkbox change updates meta
		qsa(root, '.sl-esf__advanced-panel input[type="checkbox"]').forEach(function(cb){
			cb.addEventListener('change', updateMeta);
		});

		// Clear
		const clearBtn = qs(root, '[data-sl-esf-clear]');
		if (clearBtn) {
			clearBtn.addEventListener('click', function(){
				// Reset all inputs
				const inputs = qsa(root, 'input, select');
				inputs.forEach(function(el){
					if (el.type === 'checkbox') el.checked = false;
					else if (el.tagName === 'SELECT') el.value = '';
					else if (el.type === 'hidden' && el.name === 'unit_boxes') el.value = '';
					else if (el.name === 's') el.value = '';
				});

				// Clear dynamic units
				let units = qsa(unitsWrap, '[data-sl-esf-unit]');
				units.forEach(function(u){ u.remove(); });

				updateUnitNumbers();
				serializeUnits();
				updateMeta();

				// Reset dropdowns to "Any"
				const unitsSelect = qs(root, 'select[name="units"]');
				if (unitsSelect) unitsSelect.value = '';

				const guestsSelect = qs(root, 'select[name="guests"]');
				if (guestsSelect) guestsSelect.value = '';

				const destSelect = qs(root, 'select[name="destination_term"]');
				if (destSelect) destSelect.value = '';
			});
		}

		// Where box: suggest destinations and properties once 3 letters are typed
		(function initSuggest(){
			const input = qs(root, '[data-sl-esf-where]');
			const list = qs(root, '[data-sl-esf-suggest]');
			const url = root.getAttribute('data-suggest-url');
			if (!input || !list || !url) return;

			let timer = null;
			let controller = null;
			let active = -1;

			function options(){ return qsa(list, '[data-sl-esf-option]'); }

			function close(){
				list.hidden = true;
				input.setAttribute('aria-expanded', 'false');
				input.removeAttribute('aria-activedescendant');
				active = -1;
			}

			function setActive(index){
				const opts = options();
				if (!opts.length) return;
				active = (index + opts.length) % opts.length;
				opts.forEach(function(opt, n){ opt.setAttribute('aria-selected', n === active ? 'true' : 'false'); });
				input.setAttribute('aria-activedescendant', opts[active].id);
				opts[active].scrollIntoView({ block: 'nearest' });
			}

			function render(data){
				list.innerHTML = '';
				let count = 0;

				[['destinations', 'Destinations'], ['properties', 'Properties']].forEach(function(section){
					const rows = data[section[0]] || [];
					if (!rows.length) return;

					const title = document.createElement('div');
					title.className = 'sl-esf__suggest-title';
					title.setAttribute('role', 'presentation');
					title.textContent = section[1];
					list.appendChild(title);

					rows.forEach(function(row){
						const link = document.createElement('a');
						link.className = 'sl-esf__suggest-option';
						link.id = list.id + '-' + count++;
						link.href = row.url;
						link.textContent = row.name;
						link.setAttribute('role', 'option');
						link.setAttribute('data-sl-esf-option', '');
						list.appendChild(link);
					});
				});

				if (!count) {
					const empty = document.createElement('div');
					empty.className = 'sl-esf__suggest-empty';
					empty.textContent = 'No matching destinations or properties';
					list.appendChild(empty);
				}

				active = -1;
				list.hidden = false;
				input.setAttribute('aria-expanded', 'true');
			}

			function lookup(){
				const text = input.value.trim();
				if (text.length < 3) { close(); return; }

				if (controller) controller.abort();
				controller = new AbortController();

				fetch(url + (url.indexOf('?') === -1 ? '?' : '&') + 'q=' + encodeURIComponent(text), {
					signal: controller.signal,
					headers: { Accept: 'application/json' }
				})
					.then(function(res){ return res.ok ? res.json() : null; })
					.then(function(data){ if (data && input.value.trim() === text) render(data); })
					.catch(function(){});
			}

			input.addEventListener('input', function(){
				window.clearTimeout(timer);
				timer = window.setTimeout(lookup, 200);
			});

			input.addEventListener('focus', function(){
				if (input.value.trim().length >= 3) lookup();
			});

			input.addEventListener('keydown', function(e){
				if (list.hidden) return;
				if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
				else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
				else if (e.key === 'Enter' && active > -1) { e.preventDefault(); window.location.href = options()[active].href; }
				else if (e.key === 'Escape') { close(); }
			});

			document.addEventListener('click', function(e){
				if (!input.parentNode.contains(e.target)) close();
			});

			const clearButton = qs(root, '[data-sl-esf-clear]');
			if (clearButton) clearButton.addEventListener('click', close);
		})();

		// Give each search its own shuffled order
		form.addEventListener('submit', function(){
			let shuffleInput = form.querySelector('input[name="shuffle"]');
			if (!shuffleInput) {
				shuffleInput = document.createElement('input');
				shuffleInput.type = 'hidden';
				shuffleInput.name = 'shuffle';
				form.appendChild(shuffleInput);
			}
			shuffleInput.value = String(Math.floor(Math.random() * 999999) + 1);
		});

		// Seed default units
		if (unitsSelect) {
			if (defaultUnits > 0) {
				unitsSelect.value = String(defaultUnits);
			}
			syncDynamicUnitsToSelect();
		} else {
			for (let i=0; i<defaultUnits; i++) addUnit();
		}
	}

	function getCarouselVisible(root){
		const desktop = clamp(root.getAttribute('data-sl-esf-carousel-columns-desktop') || root.getAttribute('data-sl-esf-carousel-columns'), 1, 4);
		const tablet = clamp(root.getAttribute('data-sl-esf-carousel-columns-tablet'), 1, 4);
		const mobile = clamp(root.getAttribute('data-sl-esf-carousel-columns-mobile'), 1, 4);
		if (window.innerWidth <= 767) return mobile;
		if (window.innerWidth <= 1024) return tablet;
		return desktop;
	}

	function initCarousel(root){
		if (root.getAttribute('data-sl-esf-carousel-ready') === '1') return;
		root.setAttribute('data-sl-esf-carousel-ready', '1');

		const track = qs(root, '[data-sl-esf-carousel-track]');
		if (!track) return;

		const slides = qsa(root, '[data-sl-esf-carousel-slide]');
		const prev = qs(root, '[data-sl-esf-carousel-prev]');
		const next = qs(root, '[data-sl-esf-carousel-next]');
		const dotsWrap = qs(root, '[data-sl-esf-carousel-dots]');
		const loopEnabled = root.getAttribute('data-sl-esf-carousel-loop') === '1';
		let current = 0;
		let visible = 1;
		let maxIndex = 0;
		let slideStep = 0;
		let autoplayTimer = null;
		// Opt-in (data-sl-esf-carousel-autoplay = seconds, 0 = off): also stops while hovered or focused and for
		// visitors who prefer reduced motion. Carousels without it keep their usual four-second timing.
		const autoplayAttr = root.getAttribute('data-sl-esf-carousel-autoplay');
		const optedIn = autoplayAttr !== null;
		let paused = false;
		let isMoving = false;
		let loopDirection = '';

		function getGap(){
			const styles = window.getComputedStyle(root);
			const raw = styles.getPropertyValue('--sl-esf-results-column-gap') || '40px';
			return clamp(raw, 0, 200);
		}

		function buildDots(){
			if (!dotsWrap) return;
			dotsWrap.innerHTML = '';
			const dotCount = loopEnabled && maxIndex > 0 ? slides.length : maxIndex + 1;
			for (let i = 0; i < dotCount; i++) {
				const dot = document.createElement('button');
				dot.type = 'button';
				dot.className = 'sl-esf-related-carousel__dot';
				dot.setAttribute('aria-label', 'Go to slide ' + String(i + 1));
				dot.addEventListener('click', function(){
					current = i;
					renderLoopOrder();
					update(false);
				});
				dotsWrap.appendChild(dot);
			}
		}

		function getDotIndex(){
			if (loopEnabled && slides.length) return ((current % slides.length) + slides.length) % slides.length;
			if (current < 0) return maxIndex;
			if (current > maxIndex) return maxIndex;
			return current;
		}

		function updateDots(){
			if (!dotsWrap) return;
			const activeIndex = getDotIndex();
			qsa(dotsWrap, 'button').forEach(function(dot, idx){
				const active = idx === activeIndex;
				dot.classList.toggle('is-active', active);
				dot.setAttribute('aria-current', active ? 'true' : 'false');
			});
		}

		function renderLoopOrder(){
			if (!loopEnabled || !slides.length) return;
			const normalized = getDotIndex();
			slides.forEach(function(_, idx){
				track.appendChild(slides[(normalized + idx) % slides.length]);
			});
		}

		function update(animate){
			const gap = getGap();
			const viewportWidth = root.clientWidth;
			const slideWidth = visible > 1 ? (viewportWidth - (gap * (visible - 1))) / visible : viewportWidth;
			slideStep = slideWidth + gap;

			if (animate === false) {
				track.style.transition = 'none';
			} else {
				track.style.transition = '';
			}

			slides.forEach(function(slide){
				slide.style.flex = '0 0 ' + slideWidth + 'px';
			});

			track.style.gap = gap + 'px';
			track.style.transform = loopEnabled ? 'translate3d(0,0,0)' : 'translate3d(-' + (slideStep * current) + 'px,0,0)';
			root.classList.toggle('sl-esf-related-carousel--locked', maxIndex < 1);
			// Opted-in carousels have nothing to press when there is nothing to scroll.
			if (optedIn) {
				if (prev) prev.hidden = maxIndex < 1;
				if (next) next.hidden = maxIndex < 1;
			}
			updateDots();

			if (animate === false) {
				window.requestAnimationFrame(function(){
					track.style.transition = '';
				});
			}
		}

		function resetLoopTrack(){
			track.style.transition = 'none';
			track.style.transform = 'translate3d(0,0,0)';
			window.requestAnimationFrame(function(){
				track.style.transition = '';
				isMoving = false;
			});
		}

		function goNext(){
			if (maxIndex < 1) return;

			if (loopEnabled) {
				if (isMoving) return;
				isMoving = true;
				loopDirection = 'next';
				track.style.transition = '';
				track.style.transform = 'translate3d(-' + slideStep + 'px,0,0)';
				return;
			}

			current = current >= maxIndex ? 0 : current + 1;
			update();
		}

		function goPrev(){
			if (maxIndex < 1) return;

			if (loopEnabled) {
				if (isMoving) return;
				isMoving = true;
				loopDirection = 'prev';
				current = (current - 1 + slides.length) % slides.length;
				track.insertBefore(slides[current], track.firstElementChild);
				track.style.transition = 'none';
				track.style.transform = 'translate3d(-' + slideStep + 'px,0,0)';
				track.offsetHeight;
				track.style.transition = '';
				track.style.transform = 'translate3d(0,0,0)';
				updateDots();
				return;
			}

			current = current <= 0 ? maxIndex : current - 1;
			update();
		}

		function startAutoplay(){
			if (autoplayTimer) window.clearInterval(autoplayTimer);
			autoplayTimer = null;
			if (maxIndex < 1) return;
			let delay = 4000;
			if (optedIn) {
				delay = Math.round((parseFloat(autoplayAttr) || 0) * 1000);
				if (delay <= 0) return;
				if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
			}
			autoplayTimer = window.setInterval(function(){
				if (!paused) goNext();
			}, delay);
		}

		function refresh(){
			visible = Math.max(1, Math.min(getCarouselVisible(root), slides.length || 1));
			maxIndex = Math.max(0, slides.length - visible);
			current = Math.max(0, Math.min(current, maxIndex));
			if (loopEnabled) {
				renderLoopOrder();
				maxIndex = slides.length > visible ? slides.length - 1 : 0;
			}
			buildDots();
			update(false);
			startAutoplay();
		}

		if (prev) {
			prev.addEventListener('click', function(){
				goPrev();
				startAutoplay();
			});
		}

		if (next) {
			next.addEventListener('click', function(){
				goNext();
				startAutoplay();
			});
		}

		track.addEventListener('transitionend', function(e){
			if (e.target !== track || !loopEnabled || !isMoving) {
				return;
			}

			if (loopDirection === 'next') {
				const first = track.firstElementChild;
				if (first) {
					track.appendChild(first);
				}
				current = (current + 1) % slides.length;
				updateDots();
			}

			loopDirection = '';
			resetLoopTrack();
		});

		if (optedIn) {
			root.addEventListener('mouseenter', function(){ paused = true; });
			root.addEventListener('mouseleave', function(){ paused = false; });
			root.addEventListener('focusin', function(){ paused = true; });
			root.addEventListener('focusout', function(e){
				if (!root.contains(e.relatedTarget)) paused = false;
			});
		}

		window.addEventListener('resize', refresh);
		refresh();
	}

	function initCarousels(root){
		(root || document).querySelectorAll('[data-sl-esf-carousel]').forEach(initCarousel);
	}

	// "Load More" on a category grid: every card is already in the page, the later ones just have the hidden attribute.
	function initLoadMore(root){
		(root || document).querySelectorAll('[data-sl-esf-load-more]').forEach(function(button){
			if (button.getAttribute('data-sl-esf-load-more-ready') === '1') return;
			button.setAttribute('data-sl-esf-load-more-ready', '1');
			button.addEventListener('click', function(){
				const grid = button.closest('.sl-esf-term-grid');
				if (grid) grid.querySelectorAll('[hidden]').forEach(function(card){ card.hidden = false; });
				const wrap = button.parentNode;
				if (wrap && wrap.classList.contains('sl-esf-term-grid__more')) wrap.remove(); else button.remove();
			});
		});
	}

	document.addEventListener('DOMContentLoaded', function(){
		document.querySelectorAll('.sl-esf').forEach(initOne);
		initCarousels(document);
		initLoadMore(document);
	});

	if (window.elementorFrontend && window.elementorFrontend.hooks) {
		window.elementorFrontend.hooks.addAction('frontend/element_ready/sl_esf_property_related_items.default', function($scope){
			const root = $scope && $scope[0] ? $scope[0] : document;
			initCarousels(root);
		});
	}
})();
