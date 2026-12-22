require.config({

    baseUrl: 'scripts/app',
    waitSeconds: 0,

    paths: {
        jquery: '../libs/jquery.min',
        underscore: '../libs/underscore.min',
        backbone: '../libs/backbone.min',
        text: '../libs/require.text',
        sites: '../sites'
    },

    shim: {
        jquery: {
            exports: '$'
        },
        backbone: {
            deps: ['underscore'],
            exports: 'Backbone'
        },
        underscore: {
            exports: '_'
        }
    }
});

/**
 * Setup work, that has to be done before any dependencies get executed
 */
(function waitForBackgroundPage() {
    chrome.runtime.getBackgroundPage((bg) => {
        // tab restored when browser starts may be faster than the background page
        if (!bg || !bg.appStarted) {
            setTimeout(waitForBackgroundPage, 50);
            return;
        }
        window.bg = bg;
        /**
         * Identifies this window in the `clear-events` event
         */
        window.tabID = `${Date.now()}-${Math.random()}`;
        bg.appStarted.then(() => {
            requirejs(['app'], function (app) {
                app.start();
            });
        });
    });
})();
