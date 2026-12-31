// The site's request form, in two modes that post to /api/request
// (functions/api/request.js):
//
//   pr_walkthrough  "Walk through my PR": email and a pull request link.
//                   Rendered in place into any [data-request-form="pr_walkthrough"].
//   waitlist        "Get notified for Windows or Linux": email and platform.
//                   Opened in a dialog by any [data-request-open="waitlist"]
//                   link, with data-platform preselecting an option. The page
//                   URL #notify opens it too.
//
// Elements with data-placement name where the form sits, for analytics.
//
// Events (through analytics.js):
//   request_form_opened     the dialog opened, or a visitor first focused the
//                           in-page form (once per form per page load)
//   request_form_submitted  the server answered a submission; outcome is
//                           "success" or "error", with field for a field error
//
// The checks below mirror functions/api/request.js, with the same messages.

(function () {
  // Public site key of the Turnstile widget. Local runs use Cloudflare's
  // always-pass test key, which pairs with its test secret in .dev.vars.
  var TURNSTILE_SITE_KEY = "0x4AAAAAAHLFmr0ZG-BS4Pr5";
  var TURNSTILE_TEST_KEY = "1x00000000000000000000AA";
  var isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var siteKey = isLocal ? TURNSTILE_TEST_KEY : TURNSTILE_SITE_KEY;

  var PRIVACY = "We'll only use your email to send this. Nothing else.";
  var PR_NOTE =
    "Descry is built to run on your own machine, with your own coding agent. " +
    "This preview runs on ours, so requests go into a queue. You'll get your " +
    "walkthrough by email within a day or two.";
  var PLATFORM_NAMES = { windows: "Windows", linux: "Linux", both: "Windows and Linux" };

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var ERRORS = {
    email: "That doesn't look like an email address.",
    pr_url: "That doesn't look like a link.",
    platforms: "Pick Windows, Linux or both.",
  };

  function track(event, props) {
    if (window.descryTrack) window.descryTrack(event, props);
  }

  function validEmail(value) {
    var email = value.trim();
    return email.length <= 254 && EMAIL_RE.test(email);
  }

  function validUrl(value) {
    var text = value.trim();
    if (!text || text.length > 2000 || /\s/.test(text)) return false;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) text = "https://" + text;
    try {
      var url = new URL(text);
      if (url.protocol !== "http:" && url.protocol !== "https:") return false;
      return url.hostname.indexOf(".") !== -1 || url.hostname === "localhost";
    } catch (e) {
      return false;
    }
  }

  // ---- Turnstile: loaded on first use, run invisibly on submit ----

  var turnstileReady = null;
  function loadTurnstile() {
    if (!turnstileReady) {
      turnstileReady = new Promise(function (resolve, reject) {
        window.onDescryTurnstile = function () {
          resolve(window.turnstile);
        };
        var s = document.createElement("script");
        s.src =
          "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onDescryTurnstile";
        s.async = true;
        s.onerror = function () {
          turnstileReady = null;
          reject(new Error("turnstile"));
        };
        document.head.appendChild(s);
      });
    }
    return turnstileReady;
  }

  // Resolves with a fresh token. The widget stays hidden unless Cloudflare
  // wants the visitor to click a checkbox, which then shows in its slot.
  function getToken(form) {
    return loadTurnstile().then(function (turnstile) {
      return new Promise(function (resolve, reject) {
        var slot = form.querySelector(".rf-turnstile");
        if (form._widget != null) turnstile.remove(form._widget);
        form._widget = turnstile.render(slot, {
          sitekey: siteKey,
          appearance: "interaction-only",
          execution: "render",
          callback: resolve,
          "error-callback": function () {
            reject(new Error("turnstile"));
          },
          "expired-callback": function () {
            reject(new Error("turnstile"));
          },
        });
      });
    });
  }

  // ---- Markup ----

  var uid = 0;
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) {
      node.appendChild(c);
    });
    return node;
  }

  function textField(id, name, label, type, extra) {
    var input = el("input", Object.assign({ id: id, name: name, type: type, "aria-describedby": id + "-err" }, extra));
    return el("div", { class: "rf-field" }, [
      el("label", { for: id, text: label }),
      input,
      el("p", { class: "rf-error", id: id + "-err" }),
    ]);
  }

  function platformField(id, preselect) {
    var options = [
      ["windows", "Windows"],
      ["linux", "Linux"],
      ["both", "Both"],
    ].map(function (o) {
      var input = el("input", { type: "radio", name: "platforms", value: o[0] });
      if (o[0] === preselect) input.checked = true;
      return el("label", { class: "rf-choice" }, [input, el("span", { text: o[1] })]);
    });
    return el("fieldset", { class: "rf-field", "aria-describedby": id + "-err" }, [
      el("legend", { text: "Which platform?" }),
      el("div", { class: "rf-choices" }, options),
      el("p", { class: "rf-error", id: id + "-err" }),
    ]);
  }

  function buildForm(mode, opts) {
    var id = "rf" + ++uid;
    var isPr = mode === "pr_walkthrough";
    var fields = [
      textField(id + "-email", "email", "Email", "email", {
        autocomplete: "email",
        spellcheck: "false",
        placeholder: "you@example.com",
      }),
      isPr
        ? textField(id + "-pr", "pr_url", "Link to your pull request (GitHub, GitLab or similar)", "url", {
            inputmode: "url",
            autocomplete: "off",
            spellcheck: "false",
            placeholder: "https://github.com/owner/repo/pull/123",
          })
        : platformField(id + "-platforms", opts.platform),
    ];

    // Hidden from people and assistive tech. Bots that fill it are dropped.
    var honeypot = el("div", { class: "rf-hp", "aria-hidden": "true" }, [
      el("label", { for: id + "-website", text: "Website" }),
      el("input", { id: id + "-website", name: "website", type: "text", tabindex: "-1", autocomplete: "off" }),
    ]);

    var label = isPr ? "Get my walkthrough" : "Notify me";
    var submit = el("button", { type: "submit", class: "btn btn-accent rf-submit", text: label });
    var notes = [];
    if (isPr) notes.push(el("p", { class: "rf-note", text: PR_NOTE }));
    notes.push(el("p", { class: "rf-note", text: PRIVACY }));

    var form = el(
      "form",
      { class: "rf", novalidate: "", "data-mode": mode },
      fields.concat([
        honeypot,
        el("div", { class: "rf-turnstile" }),
        el("p", { class: "rf-error rf-form-error", role: "alert" }),
        el("div", { class: "rf-actions" }, [submit]),
      ], notes)
    );
    var done = el("p", { class: "rf-success", role: "status", tabindex: "-1", hidden: "" });

    var wrapper = el("div", { class: "rf-wrap" }, [form, done]);
    wire(form, done, submit, label, mode, opts.placement);
    return wrapper;
  }

  // ---- Behaviour ----

  function showError(form, field, message) {
    var target =
      field === "email"
        ? form.querySelector('[name="email"]')
        : field === "pr_url"
          ? form.querySelector('[name="pr_url"]')
          : field === "platforms"
            ? form.querySelector("fieldset")
            : null;
    var slot = target
      ? (target.tagName === "FIELDSET" ? target : target.parentNode).querySelector(".rf-error")
      : form.querySelector(".rf-form-error");
    slot.textContent = message;
    if (target && target.tagName === "INPUT") target.setAttribute("aria-invalid", "true");
    if (target && target.tagName === "FIELDSET") target.setAttribute("aria-invalid", "true");
    return target;
  }

  function clearErrors(form) {
    form.querySelectorAll(".rf-error").forEach(function (p) {
      p.textContent = "";
    });
    form.querySelectorAll("[aria-invalid]").forEach(function (n) {
      n.removeAttribute("aria-invalid");
    });
  }

  function validate(form, mode) {
    var errors = [];
    if (!validEmail(form.email.value)) errors.push("email");
    if (mode === "pr_walkthrough") {
      if (!validUrl(form.pr_url.value)) errors.push("pr_url");
    } else if (!form.querySelector('[name="platforms"]:checked')) {
      errors.push("platforms");
    }
    return errors;
  }

  function wire(form, done, submit, label, mode, placement) {
    // The in-page form counts as opened on first focus. The dialog counts
    // itself when it opens.
    if (placement !== "dialog") {
      form.addEventListener(
        "focusin",
        function () {
          track("request_form_opened", { mode: mode, placement: placement });
          loadTurnstile().catch(function () {});
        },
        { once: true }
      );
    }

    // A field's error clears once it's been fixed.
    form.addEventListener("input", function (e) {
      var field = e.target.closest(".rf-field");
      if (!field) return;
      var err = field.querySelector(".rf-error");
      if (err && err.textContent) {
        var name = e.target.name;
        var fixed =
          name === "email"
            ? validEmail(e.target.value)
            : name === "pr_url"
              ? validUrl(e.target.value)
              : true;
        if (fixed) {
          err.textContent = "";
          (e.target.type === "radio" ? field : e.target).removeAttribute("aria-invalid");
        }
      }
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (submit.disabled) return;
      clearErrors(form);

      var errors = validate(form, mode);
      if (errors.length) {
        var first = null;
        errors.forEach(function (f) {
          var t = showError(form, f, ERRORS[f]);
          if (!first) first = t;
        });
        if (first) (first.tagName === "FIELDSET" ? first.querySelector("input") : first).focus();
        return;
      }

      submit.disabled = true;
      submit.textContent = "Sending…";
      form.setAttribute("aria-busy", "true");

      var checked = form.querySelector('[name="platforms"]:checked');
      var payload = {
        type: mode,
        email: form.email.value.trim(),
        website: form.website.value,
      };
      if (mode === "pr_walkthrough") payload.pr_url = form.pr_url.value.trim();
      else payload.platforms = checked.value;

      getToken(form)
        .then(
          function (token) {
            payload.turnstile_token = token;
            return fetch("/api/request", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            }).then(function (res) {
              return res.json().catch(function () {
                return { ok: false };
              });
            });
          },
          function () {
            return { ok: false, error: "We couldn't confirm you're a person. Please try again." };
          }
        )
        .catch(function () {
          return { ok: false, error: "We couldn't reach the server. Check your connection and try again." };
        })
        .then(function (result) {
          track("request_form_submitted", {
            mode: mode,
            placement: placement,
            outcome: result.ok ? "success" : "error",
            field: result.field,
          });

          if (result.ok) {
            done.textContent =
              mode === "pr_walkthrough"
                ? "Got it. Your walkthrough will arrive by email within a day or two."
                : "You're on the list. We'll email you when Descry runs on " +
                  PLATFORM_NAMES[payload.platforms] +
                  ".";
            form.hidden = true;
            done.hidden = false;
            done.focus();
            return;
          }

          // Keep what the visitor typed, and point at what to fix.
          var target = showError(
            form,
            result.field,
            result.error || "Something went wrong on our side. Please try again."
          );
          if (target && target.tagName === "INPUT") target.focus();
          submit.disabled = false;
          submit.textContent = label;
          form.removeAttribute("aria-busy");
        });
    });
  }

  // ---- The waitlist dialog ----

  var dialog = null;
  function openWaitlist(platform, placement) {
    if (dialog) dialog.remove();
    var close = el("button", { type: "button", class: "rf-close", "aria-label": "Close" });
    close.innerHTML =
      '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
    dialog = el("dialog", { class: "rf-dialog", id: "notify", "aria-labelledby": "rf-dialog-title" }, [
      el("div", { class: "rf-dialog-head" }, [
        el("h2", { id: "rf-dialog-title", text: "Get notified for Windows or Linux" }),
        close,
      ]),
      el("p", {
        class: "rf-dialog-sub",
        text: "Descry runs on macOS with Apple Silicon today. Leave your email and we'll tell you when it runs on yours.",
      }),
      buildForm("waitlist", { platform: platform, placement: "dialog" }),
    ]);
    close.addEventListener("click", function () {
      dialog.close();
    });
    // A click on the backdrop closes it.
    dialog.addEventListener("click", function (e) {
      if (e.target === dialog) dialog.close();
    });
    document.body.appendChild(dialog);
    dialog.showModal();
    track("request_form_opened", { mode: "waitlist", placement: placement });
    loadTurnstile().catch(function () {});
  }

  function init() {
    document.querySelectorAll('[data-request-form="pr_walkthrough"]').forEach(function (slot) {
      slot.appendChild(
        buildForm("pr_walkthrough", { placement: slot.getAttribute("data-placement") || "body" })
      );
    });

    document.addEventListener("click", function (e) {
      var link = e.target.closest && e.target.closest('[data-request-open="waitlist"]');
      if (!link) return;
      e.preventDefault();
      openWaitlist(link.getAttribute("data-platform"), link.getAttribute("data-placement") || "body");
    });

    if (location.hash === "#notify") openWaitlist(null, "link");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
