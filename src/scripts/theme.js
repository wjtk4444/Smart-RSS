/**
 * Applies light or dark theme. Loaded before anything else to avoid flash of the wrong one,
 * settings are not available then so the last used value is kept in the localStorage.
 */
(function () {
    const STORAGE_KEY = 'theme';
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
    let current = localStorage.getItem(STORAGE_KEY) || 'auto';

    function apply(targetDocument) {
        const isDark = current === 'dark' || (current === 'auto' && systemTheme.matches);
        targetDocument.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    }

    window.theme = {
        apply: apply,
        /**
         * @param settings {models/Settings}
         * @param documents {Array} documents of iframes that should follow the theme
         */
        update: function (settings, documents = []) {
            // "Invert colors" was the dark theme before the actual one was added
            current = settings.get('theme') || (settings.get('invertColors') === 'yes' ? 'dark' : 'auto');
            localStorage.setItem(STORAGE_KEY, current);
            [document, ...documents].forEach(apply);
            return current;
        }
    };

    systemTheme.addEventListener('change', () => {
        apply(document);
        [...document.querySelectorAll('iframe[name="sandbox"]')].forEach((frame) => apply(frame.contentDocument));
    });
    apply(document);
})();
