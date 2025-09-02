// ==UserScript==
// @name         Tom Corke's Userscript Utils
// @namespace    http://tomcorke.com/
// @version      0.1
// @description  Common utils for use in my other userscripts
// @author       Tom Corke
// @match        https://*/*
// @match        http://*/*
// @icon         data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==
// @grant        none
// ==/UserScript==

const createFunctionalUtilities = (utils) => {
  utils.createEventEmitter = () => {
    const eventHandlers = {};
    const eventEmitter = {};
    eventEmitter.on = (event, handler) => {
      eventHandlers[event] = eventHandlers[event] || [];
      eventHandlers[event].push(handler);
    };
    eventEmitter.emit = (event, data) => {
      if (eventHandlers[event]) {
        for (const handler of eventHandlers[event]) {
          handler(data);
        }
      }
    };
    eventEmitter.send = eventEmitter.emit;
    return eventEmitter;
  };

  utils.createToggle = (initialValue = false, onChange) => {
    let value = !!initialValue;
    const eventEmitter = utils.createEventEmitter();
    if (onChange) {
      eventEmitter.on("change", onChange);
    }
    const set = (newValue = true) => {
      value = !!newValue;
      eventEmitter.emit("change", value);
    };
    const toggle = () => set(!value);
    const get = () => value;
    return { set, toggle, eventEmitter, get };
  };

  const testValue = (value, search, isRegex, exact) => {
    if (typeof value !== "string") {
      return false;
    }
    if (isRegex) {
      return search.test(value);
    }
    return exact ? value === search : value.includes(search);
  };

  const formatResult = (path, value) => ({ path: path.join("."), value });

  const MAX_RECURSIVE_SEARCH_ASYNC_DEPTH = 10;
  const RESTRICTED_PROPERTIES = [
    "nextSibling",
    "previousSibling",
    "documentElement",
    "lastElementChild",
    "ownerDocument",
    "frameElement",
    "previousElementSibling",
    "nextElementSibling",
    "parentNode",
    "innerHTML",
    "outerHTML",
    "innerText",
    "outerText",
    "firstElementChild",
    "childNodes",
    "children",
    "parentElement",
    "textContent",
    "lastChild",
    "firstChild",
    "__SENTRY__",
  ];
  const RESTRICTED_PROPERTY_PREFIXES = ["__reactInternalInstance"];
  const RESTRICTED_PATHS = ["window.document.all"];

  async function* recursiveSearchAsync(
    obj,
    search,
    exact = false,
    path = [],
    history = []
  ) {
    if (path.length > 0 && path.length <= 4) {
      // console.log(`Searching in ${path.join('.')}`);
    }
    const isRegex = search instanceof RegExp;
    for (const key in obj) {
      // Test all string keys of object first
      if (testValue(key, search, isRegex, exact)) {
        yield formatResult([...path, key], obj[key]);
      }
    }
    const atMaxDepth = path.length === MAX_RECURSIVE_SEARCH_ASYNC_DEPTH;
    let hadMorePropertiesToDive = false;
    if (typeof obj !== "object") {
      return;
    }
    for (const key in obj) {
      if (
        RESTRICTED_PROPERTIES.includes(key) ||
        RESTRICTED_PROPERTY_PREFIXES.some((prefix) => key.startsWith(prefix))
      ) {
        continue;
      }
      // Test value
      if (testValue(obj[key], search, isRegex, exact)) {
        yield formatResult([...path, key], obj[key]);
      }
      // Prevent circular references causing problems
      if (!history.includes(obj)) {
        hadMorePropertiesToDive = true;
        if (!atMaxDepth) {
          yield* recursiveSearchAsync(
            obj[key],
            search,
            exact,
            [...path, key],
            [...history, obj]
          );
        }
      }
    }
    if (atMaxDepth && hadMorePropertiesToDive) {
      // console.warn(`Reached max recursive search async depth of ${MAX_RECURSIVE_SEARCH_ASYNC_DEPTH} at ${path.join('.')}`);
    }
  }

  utils.findGlobalProperty = async (search) => {
    // search recursively through global properties for keys or values matching search
    for await (const result of recursiveSearchAsync(window, search, false, [
      "window",
    ])) {
      console.log(`Found result at "${result.path}":`, result.value);
    }
    console.log(`Finished searching`);
  };
};

const createElementUtilities = (utils) => {
  utils.waitFor = async (selector, maxWaitMs = 10000, intervalMs = 100) => {
    let startTime = Date.now();
    while (Date.now() < startTime + maxWaitMs) {
      const e = document.querySelector(selector);
      if (e) {
        return e;
      }
      await new Promise((resolve) => {
        setTimeout(resolve, intervalMs);
      });
    }
    throw Error(`Timed out waiting for element with selector: ${selector}`);
  };

  utils.createSharedElement = (name, namespace = "_") => {
    utils.elements = utils.elements || {};
    utils.elements[namespace] = utils.elements[namespace] || {};
    if (utils.elements[namespace][name]) {
      return { element: utils.elements[namespace][name], isNew: false };
    }
    const e = document.createElement("div");
    e.classList.add("tcutils");
    document.body.appendChild(e);
    utils.elements[namespace][name] = e;
    return { element: e, isNew: true };
  };

  // Create styles in document for re-use

  const elementStyles = new CSSStyleSheet();
  elementStyles.replaceSync(`
    .tcutils {
      &.reset, & .reset {
        margin: 0;
        padding: 0;
        width: unset;
        box-shadow: unset;
        border-radius: unset;
        background-color: unset;
        background: unset;
        color: unset;
      }
      &.floating-container-top {
        top: 10px;
        flex-direction: column;
      }
      &.floating-container-bottom {
        bottom: 10px;
        flex-direction: column-reverse;
      }
      &.floating-container-left {
        left: 10px;
      }
      &.floating-container-right {
        right: 10px;
      }
      &.floating-container {
        position: fixed;
        color: white;
        font-family: monospace;
        font-size: 12px;
        display: inline-flex;
        flex-flow: column nowrap;
        gap: 5px;
        z-index: 9999;

        .content {
          background: rgba(0,0,0,0.85);
          color: white;
          font-family: monospace;
          font-size: 12px;
          padding: 10px;
          border-radius: 5px;
          display: inline-block;
          zIndex: 9998;

          &.open {
            max-height: unset;
            overflow: unset;
            padding: 10px;
            color: white;
            pointer-events: unset;
          }
          &.closed {
            max-height: 0;
            overflow: hidden;
            padding: 3px 10px;
            color: transparent;
            pointer-events: none;
          }
        }
      }
      .floating-container-toggle-arrow {
        position: absolute;
        top: -7px;
        right: -7px;
        height: 14px;
        width: 14px;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        color: white;
        border-radius: 50%;
        z-index: 9999;
        &.open {
          background: #900;
        }
        &.closed {
          background: #0a0;
        }
      }

      --toggle-height: 20px;
      --toggle-width: 48px;
      --toggle-pip-height: calc(var(--toggle-height) - 4px);
      --toggle-pip-width: 14px;

      &.tc-toggle, & .tc-toggle {
        .toggle-outer {
          width: var(--toggle-width);
          height: var(--toggle-height);
          border-radius: 3px;
          background: #aaa;
          position: relative;
          cursor: pointer;
          box-shadow: inset 0 0 0 8px #444;
          margin: 2px 0;

          &.with-label {
            margin-left: 0.5em;
          }
        }
        .toggle-inner {
          width: var(--toggle-pip-width);
          height: var(--toggle-pip-height);
          border-radius: 2px;
          top: 2px;
          position: absolute;
          transition: left 0.2s ease-out, background-color 0.2s ease-out;
          box-shadow: inset 0 0 0 1px black;

          &.on {
            left: calc(100% - (var(--toggle-pip-width) + 4px));
            background: #5f2;
          }
          &.off {
            left: 4px;
            background: #d33;
          }
        }
        > label {
          display: flex;
          align-items: center;
        }
      }
    }
  `);

  document.adoptedStyleSheets.push(elementStyles);

  utils.floatingContainer = (corner = "top-right") => {
    const { element: c, isNew: topLevelContainerIsNew } =
      utils.createSharedElement(corner, "floating-containers");

    if (topLevelContainerIsNew) {
      c.classList.add("reset", "floating-container");
      if (corner.includes("top")) {
        c.classList.add("floating-container-top");
      } else {
        c.classList.add("floating-container-bottom");
      }
      if (corner.includes("left")) {
        c.classList.add("floating-container-left");
      } else {
        c.classList.add("floating-container-right");
      }

      c.eventEmitter = utils.createEventEmitter();

      c.eventEmitter.on("toggle-visibility", (visible) => {
        Object.assign(c.style, { gap: visible ? "5px" : "1px" });
      });

      const toggleArrow = document.createElement("div");
      toggleArrow.classList.add("reset", "floating-container-toggle-arrow");
      const TOGGLE_CLOSED_CONTENT = "▼";
      const TOGGLE_OPEN_CONTENT = "▲";

      toggleArrow.classList.add("open");
      toggleArrow.innerHTML = TOGGLE_OPEN_CONTENT; //'▼';
      c.appendChild(toggleArrow);

      const onChangeVisibility = (visible) => {
        if (visible) {
          toggleArrow.classList.add("open");
          toggleArrow.classList.remove("closed");
          toggleArrow.innerHTML = TOGGLE_OPEN_CONTENT;
        } else {
          toggleArrow.classList.remove("open");
          toggleArrow.classList.add("closed");
          toggleArrow.innerHTML = TOGGLE_CLOSED_CONTENT;
        }
        c.eventEmitter.emit("toggle-visibility", visible);
      };
      const { toggle } = utils.createToggle(true, onChangeVisibility);
      toggleArrow.addEventListener("click", () => toggle());
    }

    const contentContainer = document.createElement("div");

    contentContainer.classList.add("reset", "content", "open");
    c.appendChild(contentContainer);

    c.eventEmitter.on("toggle-visibility", (visible) => {
      if (visible) {
        contentContainer.classList.remove("closed");
        contentContainer.classList.add("open");
      } else {
        contentContainer.classList.remove("open");
        contentContainer.classList.add("closed");
      }
    });

    return contentContainer;
  };

  utils.createToggleElement = (initialState = false, labelText = undefined) => {
    const w = document.createElement("div");
    w.classList.add("reset", "tcutils", "tc-toggle");

    const outer = document.createElement("div");
    const inner = document.createElement("div");
    outer.classList.add("reset", "toggle-outer");
    inner.classList.add("reset", "toggle-inner");

    if (labelText) {
      const label = document.createElement("label");
      label.classList.add("reset");
      outer.classList.add("with-label");
      label.innerHTML = labelText;
      label.appendChild(outer);
      w.appendChild(label);
    } else {
      w.appendChild(outer);
    }
    outer.appendChild(inner);

    const { set, get, toggle, eventEmitter } = utils.createToggle(initialState);

    eventEmitter.on("change", (state) => {
      if (state) {
        inner.classList.remove("off");
        inner.classList.add("on");
      } else {
        inner.classList.remove("on");
        inner.classList.add("off");
      }
    });

    // Trigger onChange to set correct display state
    set(initialState);

    outer.addEventListener("click", () => {
      toggle();
    });

    return { element: w, set, get, toggle, eventEmitter };
  };
};

(function () {
  "use strict";
  try {
    const utils = {};

    window.tomCorkeScriptUtils = utils;
    window.__utils = window.__utils || utils;

    createFunctionalUtilities(utils);
    // createToggle(initialValue, onChange): { set, get, toggle, eventEmitter }
    // createEventEmitter(): { on, emit/send }
    // async findGlobalProperty(search)

    createElementUtilities(utils);
    // async waitFor(selector)
    // createSharedElement(name, namespace): Element
    // floatingContainer(corner): Element
    // createToggleElement(initialState, labelText): { element, set, get, toggle, eventEmitter }
  } catch (e) {
    console.error(e);
  }
})();
