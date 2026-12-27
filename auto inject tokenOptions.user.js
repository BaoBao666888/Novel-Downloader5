// ==UserScript==
// @name         auto inject tokenOptions
// @namespace    http://tampermonkey.net/
// @version      0.2
// @description  auto inject tokenOptions
// @author       You
// @match        *://*.jjwxc.net/*
// @match        *://fanqienovel.com/*
// @grant        none
// ==/UserScript==

(function () {
  "use strict";

  const tokenOptions = {
    Jjwxc: "token của bạn",
  };
  window.tokenOptions = tokenOptions;
})();
