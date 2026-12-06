// js/common.js — Shared helpers for the Chess Club Chairperson pages.
// Plain (non-module) script, so it works from file:// as well as a server.
// Theme choice is persisted in localStorage under "ccc-theme".

(function () {
  'use strict';

  var STORAGE_KEY = 'ccc-theme';

  function storedTheme() {
    try { return window.localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
  }

  function systemTheme() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark' : 'light';
  }

  function currentTheme() {
    return storedTheme() || systemTheme();
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var toggles = document.querySelectorAll('[data-theme-toggle]');
    toggles.forEach(function (btn) {
      btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
      btn.textContent = theme === 'dark' ? '☀️ Light' : '🌙 Dark';
    });
  }

  function toggleTheme() {
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    try { window.localStorage.setItem(STORAGE_KEY, next); } catch (e) { /* private mode */ }
    applyTheme(next);
  }

  function initTheme() {
    applyTheme(currentTheme());
    document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
      btn.addEventListener('click', toggleTheme);
    });
  }

  // Register the service worker so the games can be installed on a phone
  // and played offline. Only on https or localhost: service workers do
  // not exist on file://, and opening the files from disk keeps working
  // as before without one.
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    var host = window.location.hostname;
    var ok = window.location.protocol === 'https:'
      || host === 'localhost' || host === '127.0.0.1';
    if (!ok) return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline install is a bonus, not a requirement */ });
    });
  }

  // Small DOM helpers shared by the game UIs.
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTheme);
  } else {
    initTheme();
  }
  registerServiceWorker();

  window.Common = { el: el, $: $, $$: $$, toggleTheme: toggleTheme, currentTheme: currentTheme };
})();
