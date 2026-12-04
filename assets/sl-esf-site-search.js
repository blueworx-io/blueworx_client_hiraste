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

	function init(){
		Array.prototype.slice.call(document.querySelectorAll('form[data-sl-esf-site-search]')).forEach(shuffleOnSubmit);
	}

	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
