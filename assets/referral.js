/**
 * SaneApps Referral Pass-Through
 * Persists ref and UTM params in localStorage (30-day expiry) + first-party cookie.
 * Appends them to all outbound buy/checkout links, including dynamically added ones.
 * Never overwrites an existing ref with an empty one (last non-empty ref wins).
 */
(function() {
  'use strict';

  var STORAGE_KEY = 'saneapps_referral';
  var EXPIRY_DAYS = 30;
  var COOKIE_NAME = 'saneapps_ref';

  var PARAMS = ['ref', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

  // Domains/patterns for buy/checkout links that should get referral params
  var BUY_PATTERNS = [
    /^https?:\/\/go\.saneapps\.com\//i,
    /^https?:\/\/apps\.apple\.com\//i,
    /^https?:\/\/checkout\./i,
    /^https?:\/\/buy\./i,
    /^https?:\/\/[^\/]*lemonsqueezy\.com\//i,
    /^https?:\/\/[^\/]*stripe\.com\//i
  ];

  // Check if a URL is a buy/checkout link
  function isBuyLink(href) {
    if (!href) return false;
    for (var i = 0; i < BUY_PATTERNS.length; i++) {
      if (BUY_PATTERNS[i].test(href)) return true;
    }
    return false;
  }

  // Get stored referral data
  function getStored() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (data.expires && data.expires < Date.now()) {
        localStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return data;
    } catch (e) {
      return null;
    }
  }

  // Save referral data to localStorage and cookie
  function save(data) {
    var expires = Date.now() + EXPIRY_DAYS * 24 * 60 * 60 * 1000;
    data.expires = expires;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {}

    // Also set first-party cookie as backup
    if (data.ref) {
      var cookieExpires = new Date(expires).toUTCString();
      document.cookie = COOKIE_NAME + '=' + encodeURIComponent(data.ref) +
        ';expires=' + cookieExpires + ';path=/;SameSite=Lax';
    }
  }

  // Read ref from cookie fallback
  function getRefFromCookie() {
    var match = document.cookie.match(new RegExp('(?:^|; )' + COOKIE_NAME + '=([^;]*)'));
    return match ? decodeURIComponent(match[1]) : null;
  }

  // Merge new params into stored, keeping non-empty values (last non-empty wins)
  function mergeParams(stored, newParams) {
    var merged = stored ? Object.assign({}, stored) : {};
    for (var key in newParams) {
      if (newParams.hasOwnProperty(key) && newParams[key]) {
        merged[key] = newParams[key];
      }
    }
    return merged;
  }

  // Parse URL params from current page
  function parseCurrentParams() {
    var params = {};
    var search = window.location.search;
    if (!search) return params;
    var pairs = search.substring(1).split('&');
    for (var i = 0; i < pairs.length; i++) {
      var pair = pairs[i].split('=');
      var key = decodeURIComponent(pair[0]);
      if (PARAMS.indexOf(key) !== -1 && pair[1]) {
        params[key] = decodeURIComponent(pair[1]);
      }
    }
    return params;
  }

  // Add referral params to a URL
  function addParamsToUrl(href, data) {
    if (!href || !data) return href;

    try {
      var url = new URL(href, window.location.origin);
      var isAppStore = /apps\.apple\.com/i.test(url.hostname);

      // For App Store, use 'ct' (campaign token) for the ref
      if (isAppStore) {
        if (data.ref && !url.searchParams.has('ct')) {
          url.searchParams.set('ct', data.ref);
        }
        // Also add pt (provider token) and mt (media type) if not present
        if (!url.searchParams.has('mt')) {
          url.searchParams.set('mt', '8');
        }
      } else {
        // For other buy links, add ref and UTM params
        for (var i = 0; i < PARAMS.length; i++) {
          var key = PARAMS[i];
          if (data[key] && !url.searchParams.has(key)) {
            url.searchParams.set(key, data[key]);
          }
        }
      }

      return url.toString();
    } catch (e) {
      return href;
    }
  }

  // Process a single link element
  function processLink(link) {
    var href = link.getAttribute('href');
    if (!isBuyLink(href)) return;

    var data = getStored();
    if (!data || !Object.keys(data).some(function(k) { return PARAMS.indexOf(k) !== -1 && data[k]; })) {
      // Try cookie fallback for ref
      var cookieRef = getRefFromCookie();
      if (cookieRef) {
        data = data || {};
        data.ref = cookieRef;
      }
    }

    if (!data) return;

    var newHref = addParamsToUrl(href, data);
    if (newHref !== href) {
      link.setAttribute('href', newHref);
    }

    // Add rel attributes for paid/sponsored links
    addRelAttributes(link);
  }

  // Add appropriate rel attributes to buy/affiliate links
  function addRelAttributes(link) {
    var href = link.getAttribute('href');
    if (!isBuyLink(href)) return;

    var rel = link.getAttribute('rel') || '';
    var attrs = rel.split(/\s+/).filter(Boolean);
    var needed = ['nofollow', 'sponsored', 'noopener'];

    for (var i = 0; i < needed.length; i++) {
      if (attrs.indexOf(needed[i]) === -1) {
        attrs.push(needed[i]);
      }
    }

    link.setAttribute('rel', attrs.join(' '));
  }

  // Process all links in the document
  function processAllLinks() {
    var links = document.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      processLink(links[i]);
    }
  }

  // Initialize on page load
  function init() {
    // Get current URL params
    var newParams = parseCurrentParams();

    // Get stored data
    var stored = getStored();

    // If no stored data, check cookie fallback
    if (!stored) {
      var cookieRef = getRefFromCookie();
      if (cookieRef) {
        stored = { ref: cookieRef };
      }
    }

    // Merge and save if we have new params
    var hasNewParams = Object.keys(newParams).length > 0;
    if (hasNewParams) {
      var merged = mergeParams(stored, newParams);
      save(merged);
    } else if (stored && !stored.expires) {
      // Re-save to refresh expiry
      save(stored);
    }

    // Process existing links
    processAllLinks();

    // Watch for dynamically added links
    if (typeof MutationObserver !== 'undefined') {
      var observer = new MutationObserver(function(mutations) {
        for (var i = 0; i < mutations.length; i++) {
          var mutation = mutations[i];
          if (mutation.type === 'childList') {
            var nodes = mutation.addedNodes;
            for (var j = 0; j < nodes.length; j++) {
              var node = nodes[j];
              if (node.nodeType === 1) {
                if (node.tagName === 'A') {
                  processLink(node);
                } else if (node.querySelectorAll) {
                  var links = node.querySelectorAll('a[href]');
                  for (var k = 0; k < links.length; k++) {
                    processLink(links[k]);
                  }
                }
              }
            }
          } else if (mutation.type === 'attributes' && mutation.attributeName === 'href') {
            if (mutation.target.tagName === 'A') {
              processLink(mutation.target);
            }
          }
        }
      });

      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['href']
      });
    }
  }

  // Run when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
