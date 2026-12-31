// Site analytics (PostHog, US cloud, cookieless).
//
// The project token is public by design: it can only send events, never
// read them, so it lives here in the page rather than in an env file.
// Paste it below. Until then, nothing is loaded or sent.
//
// Events sent on top of PostHog's automatic pageviews and click autocapture:
//   section_viewed          a tagged section scrolled into view (once per page load)
//   cta_clicked             a button or nav/footer link was clicked
//   copy_install_command    the install command was copied (button or Cmd+C)
//   hero_video_played       the homepage hero video started (once per page load;
//                           trigger is "autoplay" or "button")
//   live_demo_clicked       the hero's "Try a live demo" button was clicked
//   try_it_opened           the homepage demo window switched to "Try it"
//                           (source is "tab" or "button")
//
// Install-script events (install_started, install_completed, install_failed)
// are sent server-side by functions/api/install-event.js, not from here.

(function () {
  var POSTHOG_TOKEN = "phc_wfH5TVrdEEbSSxLPwcEwZGgABK7tntAsQMzyVLWLgL3a";
  var POSTHOG_HOST = "https://us.i.posthog.com";

  var isPlaceholder = POSTHOG_TOKEN.indexOf("REPLACE_ME") !== -1;
  var isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  // Local runs stay out of the real data unless ?ph_debug is in the URL.
  if (isPlaceholder || (isLocal && location.search.indexOf("ph_debug") === -1)) {
    window.descryTrack = function () {};
    return;
  }

  // Official PostHog loader snippet: queues calls until the library arrives.
  !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="capture identify alias people.set people.set_once set_config register register_once unregister opt_out_capturing has_opted_out_capturing opt_in_capturing reset isFeatureEnabled onFeatureFlags getFeatureFlag getFeatureFlagPayload reloadFeatureFlags group updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures getActiveMatchingSurveys getSurveys onSessionId".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);

  posthog.init(POSTHOG_TOKEN, {
    api_host: POSTHOG_HOST,
    persistence: "memory", // cookieless: no cookies or localStorage, so no consent banner
    person_profiles: "identified_only",
    autocapture: true,
    capture_pageview: true,
    capture_pageleave: true,
    enable_heatmaps: true,
  });

  var page = location.pathname.replace(/\.html$/, "").replace(/^\/$/, "/index");

  window.descryTrack = function (event, props) {
    var p = props || {};
    p.page = page;
    posthog.capture(event, p);
  };

  // Where on the page a click happened, so the same CTA in different spots
  // can be told apart (e.g. the header "Download" vs the footer one).
  function placement(el) {
    if (el.closest("header")) return "header";
    if (el.closest("footer")) return "footer";
    if (el.closest(".cta-band")) return "cta_band";
    if (el.closest(".hero")) return "hero";
    return "body";
  }

  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a.btn, header a, footer a, .cta-band a");
    if (!a) return;
    window.descryTrack("cta_clicked", {
      label: a.textContent.trim(),
      href: a.getAttribute("href"),
      placement: placement(a),
    });
  });

  document.addEventListener("DOMContentLoaded", function () {
    var tagged = document.querySelectorAll("[data-section]");
    if (!("IntersectionObserver" in window) || !tagged.length) return;
    var seen = {};
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          var name = entry.target.getAttribute("data-section");
          if (!entry.isIntersecting || seen[name]) return;
          seen[name] = true;
          window.descryTrack("section_viewed", { section: name });
          io.unobserve(entry.target);
        });
      },
      // Fires once a section reaches the top 60% of the viewport. A ratio
      // threshold would never fire for sections taller than the screen.
      { threshold: 0, rootMargin: "0px 0px -40% 0px" }
    );
    tagged.forEach(function (el) {
      io.observe(el);
    });
  });
})();
