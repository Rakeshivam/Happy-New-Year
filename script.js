'use strict';
console.clear();

// This is a prime example of what starts out as a simple project
// and snowballs way beyond its intended size. It's a little clunky
// reading/working on this single file, but here it is anyways :)

const IS_MOBILE = window.innerWidth <= 640;
const IS_DESKTOP = window.innerWidth > 800;
const IS_HEADER = IS_DESKTOP && window.innerHeight < 300;
// Detect high end devices. This will be a moving target.
const IS_HIGH_END_DEVICE = (() => {
	const hwConcurrency = navigator.hardwareConcurrency;
	if (!hwConcurrency) {
		return false;
	}
	// Large screens indicate a full size computer, which often have hyper threading these days.
	// So a quad core desktop machine has 8 cores. We'll place a higher min threshold there.
	const minCount = window.innerWidth <= 1024 ? 4 : 8;
	return hwConcurrency >= minCount;
})();
// Prevent canvases from getting too large on ridiculous screen sizes.
// 8K - can restrict this if needed
const MAX_WIDTH = 7680;
const MAX_HEIGHT = 4320;
const GRAVITY = 0.9; // Acceleration in px/s
let simSpeed = 1;

function getDefaultScaleFactor() {
	if (IS_MOBILE) return 0.9;
	if (IS_HEADER) return 0.75;
	return 1;
}

// Width/height values that take scale into account.
// USE THESE FOR DRAWING POSITIONS
let stageW, stageH;

// All quality globals will be overwritten and updated via `configDidUpdate`.
let quality = 1;
let isLowQuality = false;
let isNormalQuality = true;
let isHighQuality = false;

const QUALITY_LOW = 1;
const QUALITY_NORMAL = 2;
const QUALITY_HIGH = 3;

const SKY_LIGHT_NONE = 0;
const SKY_LIGHT_DIM = 1;
const SKY_LIGHT_NORMAL = 2;

const COLOR = {
	Red: '#ff0043',
	Green: '#14fc56',
	Blue: '#1e7fff',
	Purple: '#e60aff',
	Gold: '#ffbf36',
	Champagne: '#ffe49e',
	WarmWhite: '#fff6dc',
	Amber: '#ff9d2e',
	RoseGold: '#ff9fb2',
	Blush: '#ffd1dc',
	Cyan: '#38f2ff',
	White: '#ffffff'
};

const COLOR_THEMES = {
	'royal-gold': {
		label: 'Royal Gold',
		colors: [COLOR.Gold, COLOR.Champagne, COLOR.WarmWhite, COLOR.Amber]
	},
	'rose-champagne': {
		label: 'Rose Champagne',
		colors: [COLOR.RoseGold, COLOR.Blush, COLOR.Champagne, COLOR.WarmWhite]
	},
	'midnight-neon': {
		label: 'Midnight Neon',
		colors: [COLOR.Cyan, COLOR.Blue, COLOR.Purple, COLOR.White]
	},
	'classic': {
		label: 'Classic Rainbow',
		colors: [COLOR.Red, COLOR.Green, COLOR.Blue, COLOR.Purple, COLOR.Gold, COLOR.Champagne, COLOR.White]
	}
};

function haptic(pattern) {
	try {
		if (navigator.vibrate) navigator.vibrate(pattern);
	} catch (e) {}
}

// Special invisible color (not rendered, and therefore not in COLOR map)
const INVISIBLE = '_INVISIBLE_';

const PI_2 = Math.PI * 2;
const PI_HALF = Math.PI * 0.5;

// Stage.disableHighDPI = true;
const trailsStage = new Stage('trails-canvas');
const mainStage = new Stage('main-canvas');
const stages = [
	trailsStage,
	mainStage
];



// Fullscreen helpers, using Fscreen for prefixes.
function fullscreenEnabled() {
	return fscreen.fullscreenEnabled;
}

// Note that fullscreen state is synced to store, and the store should be the source
// of truth for whether the app is in fullscreen mode or not.
function isFullscreen() {
	return !!fscreen.fullscreenElement;
}

// Attempt to toggle fullscreen mode.
function toggleFullscreen() {
	if (fullscreenEnabled()) {
		if (isFullscreen()) {
			fscreen.exitFullscreen();
		} else {
			fscreen.requestFullscreen(document.documentElement);
		}
	}
}

// Sync fullscreen changes with store. An event listener is necessary because the user can
// toggle fullscreen mode directly through the browser, and we want to react to that.
fscreen.addEventListener('fullscreenchange', () => {
	store.setState({ fullscreen: isFullscreen() });
});




function getDefaultConfig() {
	return {
		theme: 'royal-gold',
		quality: String(IS_HIGH_END_DEVICE ? QUALITY_HIGH : QUALITY_NORMAL), // will be mirrored to a global variable named `quality` in `configDidUpdate`, for perf.
		shell: 'Random',
		size: IS_DESKTOP
			? '3' // Desktop default
			: IS_HEADER
				? '1.2' // Profile header default (doesn't need to be an int)
				: '2', // Mobile default
		autoLaunch: true,
		finale: false,
		skyLighting: SKY_LIGHT_NORMAL + '',
		hideControls: IS_HEADER,
		longExposure: false,
		scaleFactor: getDefaultScaleFactor()
	};
}

// Simple state container; the source of truth.
const store = {
	_listeners: new Set(),
	_dispatch(prevState) {
		this._listeners.forEach(listener => listener(this.state, prevState))
	},
	
	state: {
		// will be unpaused in init()
		paused: true,
		soundEnabled: false,
		soundInteracted: false,
		menuOpen: false,
		shareOpen: false,
		lanternOpen: false,
		openHelpTopic: null,
		fullscreen: isFullscreen(),
		// Note that config values used for <select>s must be strings, unless manually converting values to strings
		// at render time, and parsing on change.
		config: getDefaultConfig()
	},
	
	setState(nextState) {
		const prevState = this.state;
		this.state = Object.assign({}, this.state, nextState);
		this._dispatch(prevState);
		this.persist();
	},
	
	subscribe(listener) {
		this._listeners.add(listener);
		return () => this._listeners.delete(listener);
	},
	
	// Load / persist select state to localStorage
	// Mutates state because `store.load()` should only be called once immediately after store is created, before any subscriptions.
	load() {
		const serializedData = localStorage.getItem('cm_fireworks_data');
		if (serializedData) {
			const {
				schemaVersion,
				data
			} = JSON.parse(serializedData);
			
			const config = this.state.config;
			switch(schemaVersion) {
				case '1.1':
					config.quality = data.quality;
					config.size = data.size;
					config.skyLighting = data.skyLighting;
					break;
				case '1.2':
					config.quality = data.quality;
					config.size = data.size;
					config.skyLighting = data.skyLighting;
					config.scaleFactor = data.scaleFactor;
					break;
				case '1.3':
					config.quality = data.quality;
					config.size = data.size;
					config.skyLighting = data.skyLighting;
					config.scaleFactor = data.scaleFactor;
					if (data.theme && COLOR_THEMES[data.theme]) {
						config.theme = data.theme;
					}
					break;
				default:
					throw new Error('version switch should be exhaustive');
			}
			console.log(`Loaded config (schema version ${schemaVersion})`);
		}
		// Deprecated data format. Checked with care (it's not namespaced).
		else if (localStorage.getItem('schemaVersion') === '1') {
			let size;
			// Attempt to parse data, ignoring if there is an error.
			try {
				const sizeRaw = localStorage.getItem('configSize');
				size = typeof sizeRaw === 'string' && JSON.parse(sizeRaw);
			}
			catch(e) {
				console.log('Recovered from error parsing saved config:');
				console.error(e);
				return;
			}
			// Only restore validated values
			const sizeInt = parseInt(size, 10);
			if (sizeInt >= 0 && sizeInt <= 4) {
				this.state.config.size = String(sizeInt);
			}
		}
	},
	
	persist() {
		const config = this.state.config;
		localStorage.setItem('cm_fireworks_data', JSON.stringify({
			schemaVersion: '1.3',
			data: {
				theme: config.theme,
				quality: config.quality,
				size: config.size,
				skyLighting: config.skyLighting,
				scaleFactor: config.scaleFactor
			}
		}));
	}
};


if (!IS_HEADER) {
	store.load();
}

// Actions
// ---------

function togglePause(toggle) {
	const paused = store.state.paused;
	let newValue;
	if (typeof toggle === 'boolean') {
		newValue = toggle;
	} else {
		newValue = !paused;
	}

	if (paused !== newValue) {
		store.setState({ paused: newValue });
	}
}

function toggleSound(toggle) {
	const nextSound = typeof toggle === 'boolean' ? toggle : !store.state.soundEnabled;
	store.setState({ soundEnabled: nextSound, soundInteracted: true });
}

function toggleMenu(toggle) {
	const nextOpen = typeof toggle === 'boolean' ? toggle : !store.state.menuOpen;
	store.setState({
		menuOpen: nextOpen,
		shareOpen: nextOpen ? false : store.state.shareOpen,
		lanternOpen: nextOpen ? false : store.state.lanternOpen
	});
}

function toggleShare(toggle) {
	const nextOpen = typeof toggle === 'boolean' ? toggle : !store.state.shareOpen;
	store.setState({
		shareOpen: nextOpen,
		menuOpen: nextOpen ? false : store.state.menuOpen,
		lanternOpen: nextOpen ? false : store.state.lanternOpen
	});
	if (nextOpen && typeof updateSharePreview === 'function') {
		updateSharePreview();
		setTimeout(() => {
			if (appNodes.shareNameInput) {
				appNodes.shareNameInput.focus();
			}
		}, 120);
	}
}

function toggleLantern(toggle) {
	const nextOpen = typeof toggle === 'boolean' ? toggle : !store.state.lanternOpen;
	store.setState({
		lanternOpen: nextOpen,
		menuOpen: nextOpen ? false : store.state.menuOpen,
		shareOpen: nextOpen ? false : store.state.shareOpen
	});
	if (nextOpen) {
		setTimeout(() => {
			if (appNodes.lanternWishInput) {
				appNodes.lanternWishInput.focus();
			}
		}, 120);
	}
}

function updateConfig(nextConfig) {
	nextConfig = nextConfig || getConfigFromDOM();
	store.setState({
		config: Object.assign({}, store.state.config, nextConfig)
	});
	
	configDidUpdate();
}

let resetFeedbackTimer = null;
function resetConfigToDefault() {
	try {
		localStorage.removeItem('cm_fireworks_data');
	} catch (e) {}
	simSpeed = 1;
	store.setState({
		config: getDefaultConfig()
	});
	configDidUpdate();
	handleResize();
	if (isFullscreen()) {
		toggleFullscreen();
	}
	if (appNodes.resetSettingsBtn) {
		const useEl = appNodes.resetSettingsBtn.querySelector('use');
		const labelEl = appNodes.resetSettingsBtn.querySelector('span');
		appNodes.resetSettingsBtn.classList.add('reset-done');
		if (useEl) {
			useEl.setAttribute('href', '#icon-check');
			useEl.setAttribute('xlink:href', '#icon-check');
		}
		if (labelEl) labelEl.textContent = 'Defaults Restored';
		clearTimeout(resetFeedbackTimer);
		resetFeedbackTimer = setTimeout(() => {
			appNodes.resetSettingsBtn.classList.remove('reset-done');
			if (useEl) {
				useEl.setAttribute('href', '#icon-reset');
				useEl.setAttribute('xlink:href', '#icon-reset');
			}
			if (labelEl) labelEl.textContent = 'Reset to Default';
		}, 1800);
	}
}

// Map config to various properties & apply side effects
function configDidUpdate() {
	const config = store.state.config;
	
	quality = qualitySelector();
	isLowQuality = quality === QUALITY_LOW;
	isNormalQuality = quality === QUALITY_NORMAL;
	isHighQuality = quality === QUALITY_HIGH;
	
	if (skyLightingSelector() === SKY_LIGHT_NONE && appNodes.skyTint) {
		appNodes.skyTint.style.backgroundColor = 'rgba(0, 0, 0, 0)';
	}
	
	Spark.drawWidth = quality === QUALITY_HIGH ? 0.75 : 1;
}

// Selectors
// -----------

const isRunning = (state=store.state) => !state.paused && !state.menuOpen && !state.shareOpen && !state.lanternOpen;
// Whether user has enabled sound.
const soundEnabledSelector = (state=store.state) => state.soundEnabled;
// Whether any sounds are allowed, taking into account multiple factors.
const canPlaySoundSelector = (state=store.state) => isRunning(state) && soundEnabledSelector(state);
// Active color theme key.
const themeSelector = () => store.state.config.theme || 'royal-gold';
// Convert quality to number.
const qualitySelector = () => +store.state.config.quality;
const shellNameSelector = () => store.state.config.shell;
// Convert shell size to number.
const shellSizeSelector = () => +store.state.config.size;
const finaleSelector = () => store.state.config.finale;
const skyLightingSelector = () => +store.state.config.skyLighting;
const scaleFactorSelector = () => store.state.config.scaleFactor;



// Help Content
const helpContent = {
	colorTheme: {
		header: 'Color Theme',
		body: 'Switch the fireworks palette between Royal Gold, Rose Champagne, Midnight Neon, or Classic Rainbow!'
	},
	shellType: {
		header: 'Fireworks Type',
		body: 'Choose the fireworks style launched in the sky. Select "Random" for a mix including Heart, Ring, Willow, and more!'
	},
	shellSize: {
		header: 'Fireworks Size',
		body: 'Larger shells create bigger bursts with more stars and richer effects, though they require more processing power.'
	},
	quality: {
		header: 'Graphics Quality',
		body: 'Adjust spark density and visual smoothness. Lower this if animations feel sluggish on your device.'
	},
	skyLighting: {
		header: 'Sky Glow',
		body: 'Illuminates the midnight sky and water reflection as fireworks explode. Set to "Dim" or "None" for a darker night sky.'
	},
	scaleFactor: {
		header: 'Display Scale',
		body: 'Scales all fireworks up or down, moving your viewpoint closer or farther away. Great for phones and tablets.'
	},
	autoLaunch: {
		header: 'Auto Launch',
		body: 'Automatically launches fireworks sequences. Sit back and enjoy, or turn off to tap manually.'
	},
	finaleMode: {
		header: 'Finale Mode',
		body: 'Keeps intense celebration barrages firing non-stop. May cause lag on older devices. Requires "Auto Launch".'
	},
	hideControls: {
		header: 'Hide Controls',
		body: 'Hides the floating top-right toolbar for clean screenshots. While hidden, tap the top-right corner to reopen settings.'
	},
	fullscreen: {
		header: 'Full Screen',
		body: 'Switch to full screen mode for the most immersive New Year sky.'
	},
	longExposure: {
		header: 'Long Exposure',
		body: 'Preserves sweeping light trails in the sky, just like an open camera shutter.'
	}
};

const nodeKeyToHelpKey = {
	colorThemeLabel: 'colorTheme',
	shellTypeLabel: 'shellType',
	shellSizeLabel: 'shellSize',
	qualityLabel: 'quality',
	skyLightingLabel: 'skyLighting',
	scaleFactorLabel: 'scaleFactor',
	autoLaunchLabel: 'autoLaunch',
	finaleModeLabel: 'finaleMode',
	hideControlsLabel: 'hideControls',
	fullscreenLabel: 'fullscreen',
	longExposureLabel: 'longExposure'
};


// Render app UI / keep in sync with state
const appNodes = {
	stageContainer: '.stage-container',
	canvasContainer: '.canvas-container',
	skyCanvas: '#sky-canvas',
	skyTint: '#sky-tint',
	waterCanvas: '#water-canvas',
	welcomeIntro: '.welcome-intro',
	welcomeIntroTitle: '.welcome-intro__title',
	welcomeOpenBtn: '.welcome-open-btn',
	welcomeSkipBtn: '.welcome-skip-btn',
	controls: '.controls',
	menu: '.menu',
	menuBackdrop: '.menu__backdrop',
	menuInnerWrap: '.menu__inner-wrap',
	closeMenuBtn: '.close-menu-btn',
	resetSettingsBtn: '.reset-settings-btn',
	pauseBtn: '.pause-btn',
	pauseBtnSVG: '.pause-btn use',
	soundBtn: '.sound-btn',
	soundBtnSVG: '.sound-btn use',
	finaleBtn: '.finale-btn',
	lanternBtn: '.lantern-btn',
	shareBtn: '.share-btn',
	fullscreenBtn: '.fullscreen-btn',
	fullscreenBtnSVG: '.fullscreen-btn use',
	settingsBtn: '.settings-btn',
	tapHint: '.tap-hint',
	greetingTitleText: '.greeting-title-text',
	greetingMsg: '.greeting-msg',
	countdown: '.countdown',
	countdownGrid: '.countdown-grid',
	countdownProgress: '.countdown-progress',
	countdownProgressFill: '.countdown-progress__fill',
	countdownDone: '.countdown-done',
	countdownDaysWrap: '[data-unit-wrap="days"]',
	countdownDaysSep: '[data-unit-wrap="days-sep"]',
	countdownDays: '[data-unit="days"]',
	countdownHours: '[data-unit="hours"]',
	countdownMinutes: '[data-unit="minutes"]',
	countdownSeconds: '[data-unit="seconds"]',
	colorTheme: '.color-theme',
	colorThemeLabel: '.color-theme-label',
	shellType: '.shell-type',
	shellTypeLabel: '.shell-type-label',
	shellSize: '.shell-size',
	shellSizeLabel: '.shell-size-label',
	quality: '.quality-ui',
	qualityLabel: '.quality-ui-label',
	skyLighting: '.sky-lighting',
	skyLightingLabel: '.sky-lighting-label',
	scaleFactor: '.scaleFactor',
	scaleFactorLabel: '.scaleFactor-label',
	autoLaunch: '.auto-launch',
	autoLaunchLabel: '.auto-launch-label',
	finaleModeFormOption: '.form-option--finale-mode',
	finaleMode: '.finale-mode',
	finaleModeLabel: '.finale-mode-label',
	hideControls: '.hide-controls',
	hideControlsLabel: '.hide-controls-label',
	fullscreenFormOption: '.form-option--fullscreen',
	fullscreen: '.fullscreen',
	fullscreenLabel: '.fullscreen-label',
	longExposure: '.long-exposure',
	longExposureLabel: '.long-exposure-label',
	
	// Lantern UI
	lanternModal: '.lantern-modal',
	lanternModalOverlay: '.lantern-modal__overlay',
	lanternModalCloseBtn: '.lantern-modal__close-btn',
	lanternWishInput: '.lantern-wish-input',
	lanternReleaseBtn: '.lantern-release-btn',
	
	// Share UI
	shareModal: '.share-modal',
	shareModalOverlay: '.share-modal__overlay',
	shareModalCloseBtn: '.share-modal__close-btn',
	shareNameInput: '.share-name-input',
	sharePreviewText: '.share-preview-text',
	shareUrlPreview: '.share-url-preview',
	shareCopyBtn: '.share-copy-btn',
	shareWhatsappBtn: '.share-whatsapp-btn',
	shareDownloadBtn: '.share-download-btn',
	
	// Help UI
	helpModal: '.help-modal',
	helpModalOverlay: '.help-modal__overlay',
	helpModalHeader: '.help-modal__header',
	helpModalBody: '.help-modal__body',
	helpModalCloseBtn: '.help-modal__close-btn'
};

// Convert appNodes selectors to dom nodes
Object.keys(appNodes).forEach(key => {
	appNodes[key] = document.querySelector(appNodes[key]);
});

// Remove fullscreen controls if not supported.
if (!fullscreenEnabled()) {
	appNodes.fullscreenFormOption.classList.add('remove');
	appNodes.fullscreenBtn.classList.add('remove');
}

// First render is called in init()
function renderApp(state) {
	const pauseBtnIcon = `#icon-${state.paused ? 'play' : 'pause'}`;
	const soundBtnIcon = `#icon-sound-${soundEnabledSelector(state) ? 'on' : 'off'}`;
	const fullscreenBtnIcon = `#icon-${state.fullscreen ? 'fullscreen-exit' : 'fullscreen'}`;
	appNodes.pauseBtnSVG.setAttribute('href', pauseBtnIcon);
	appNodes.pauseBtnSVG.setAttribute('xlink:href', pauseBtnIcon);
	appNodes.pauseBtn.setAttribute('aria-label', state.paused ? 'Resume fireworks' : 'Pause fireworks');
	appNodes.soundBtnSVG.setAttribute('href', soundBtnIcon);
	appNodes.soundBtnSVG.setAttribute('xlink:href', soundBtnIcon);
	appNodes.soundBtn.setAttribute('aria-label', soundEnabledSelector(state) ? 'Mute sound' : 'Enable sound');
	appNodes.soundBtn.classList.toggle('sound-active', soundEnabledSelector(state));
	appNodes.soundBtn.classList.toggle('sound-dismissed', state.soundInteracted);
	if (appNodes.fullscreenBtnSVG) {
		appNodes.fullscreenBtnSVG.setAttribute('href', fullscreenBtnIcon);
		appNodes.fullscreenBtnSVG.setAttribute('xlink:href', fullscreenBtnIcon);
	}
	const anyOverlayOpen = state.menuOpen || state.shareOpen || state.lanternOpen;
	appNodes.controls.classList.toggle('hide', anyOverlayOpen || state.config.hideControls);
	appNodes.canvasContainer.classList.toggle('blur', anyOverlayOpen);
	appNodes.menu.classList.toggle('hide', !state.menuOpen);
	appNodes.shareModal.classList.toggle('hide', !state.shareOpen);
	appNodes.lanternModal.classList.toggle('hide', !state.lanternOpen);
	appNodes.finaleModeFormOption.style.opacity = state.config.autoLaunch ? 1 : 0.4;
	
	appNodes.colorTheme.value = state.config.theme || 'royal-gold';
	appNodes.quality.value = state.config.quality;
	appNodes.shellType.value = state.config.shell;
	appNodes.shellSize.value = state.config.size;
	appNodes.autoLaunch.checked = state.config.autoLaunch;
	appNodes.finaleMode.checked = state.config.finale;
	appNodes.skyLighting.value = state.config.skyLighting;
	appNodes.hideControls.checked = state.config.hideControls;
	appNodes.fullscreen.checked = state.fullscreen;
	appNodes.longExposure.checked = state.config.longExposure;
	appNodes.scaleFactor.value = state.config.scaleFactor.toFixed(2);
	
	appNodes.menuInnerWrap.style.opacity = state.openHelpTopic ? 0.35 : 1;
	appNodes.helpModal.classList.toggle('active', !!state.openHelpTopic);
	if (state.openHelpTopic) {
		const { header, body } = helpContent[state.openHelpTopic];
		appNodes.helpModalHeader.textContent = header;
		appNodes.helpModalBody.textContent = body;
	}
}

store.subscribe(renderApp);

// Perform side effects on state changes
function handleStateChange(state, prevState) {
	const canPlaySound = canPlaySoundSelector(state);
	const canPlaySoundPrev = canPlaySoundSelector(prevState);
	
	if (canPlaySound !== canPlaySoundPrev) {
		if (canPlaySound) {
			soundManager.resumeAll();
		} else {
			soundManager.pauseAll();
		}
	}
}

store.subscribe(handleStateChange);


function getConfigFromDOM() {
	return {
		theme: appNodes.colorTheme.value,
		quality: appNodes.quality.value,
		shell: appNodes.shellType.value,
		size: appNodes.shellSize.value,
		autoLaunch: appNodes.autoLaunch.checked,
		finale: appNodes.finaleMode.checked,
		skyLighting: appNodes.skyLighting.value,
		longExposure: appNodes.longExposure.checked,
		hideControls: appNodes.hideControls.checked,
		// Store value as number.
		scaleFactor: parseFloat(appNodes.scaleFactor.value)
	};
};

const updateConfigNoEvent = () => updateConfig();
appNodes.colorTheme.addEventListener('input', updateConfigNoEvent);
appNodes.quality.addEventListener('input', updateConfigNoEvent);
appNodes.shellType.addEventListener('input', updateConfigNoEvent);
appNodes.shellSize.addEventListener('input', updateConfigNoEvent);
appNodes.autoLaunch.addEventListener('click', () => setTimeout(updateConfig, 0));
appNodes.finaleMode.addEventListener('click', () => setTimeout(updateConfig, 0));
appNodes.skyLighting.addEventListener('input', updateConfigNoEvent);
appNodes.longExposure.addEventListener('click', () => setTimeout(updateConfig, 0));
appNodes.hideControls.addEventListener('click', () => setTimeout(updateConfig, 0));
appNodes.fullscreen.addEventListener('click', () => setTimeout(toggleFullscreen, 0));
// Changing scaleFactor requires triggering resize handling code as well.
appNodes.scaleFactor.addEventListener('input', () => {
	updateConfig();
	handleResize();
});

Object.keys(nodeKeyToHelpKey).forEach(nodeKey => {
	const helpKey = nodeKeyToHelpKey[nodeKey];
	const el = appNodes[nodeKey];
	el.addEventListener('click', () => {
		store.setState({ openHelpTopic: helpKey });
	});
	el.addEventListener('keydown', (e) => {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			store.setState({ openHelpTopic: helpKey });
		}
	});
});

appNodes.helpModalCloseBtn.addEventListener('click', () => {
	store.setState({ openHelpTopic: null });
});

appNodes.helpModalOverlay.addEventListener('click', () => {
	store.setState({ openHelpTopic: null });
});

appNodes.pauseBtn.addEventListener('click', () => togglePause());
appNodes.soundBtn.addEventListener('click', () => toggleSound());
appNodes.finaleBtn.addEventListener('click', () => triggerGrandFinale());
appNodes.lanternBtn.addEventListener('click', () => toggleLantern(true));
appNodes.shareBtn.addEventListener('click', () => toggleShare(true));
appNodes.fullscreenBtn.addEventListener('click', () => toggleFullscreen());
appNodes.settingsBtn.addEventListener('click', () => toggleMenu(true));
appNodes.closeMenuBtn.addEventListener('click', () => toggleMenu(false));
appNodes.resetSettingsBtn.addEventListener('click', () => resetConfigToDefault());
appNodes.menuBackdrop.addEventListener('click', () => toggleMenu(false));
appNodes.lanternModalCloseBtn.addEventListener('click', () => toggleLantern(false));
appNodes.lanternModalOverlay.addEventListener('click', () => toggleLantern(false));
appNodes.shareModalCloseBtn.addEventListener('click', () => toggleShare(false));
appNodes.shareModalOverlay.addEventListener('click', () => toggleShare(false));



// Constant derivations
const COLOR_NAMES = Object.keys(COLOR);
const COLOR_CODES = COLOR_NAMES.map(colorName => COLOR[colorName]);
// Invisible stars need an indentifier, even through they won't be rendered - physics still apply.
const COLOR_CODES_W_INVIS = [...COLOR_CODES, INVISIBLE];
// Map of color codes to their index in the array. Useful for quickly determining if a color has already been updated in a loop.
const COLOR_CODE_INDEXES = COLOR_CODES_W_INVIS.reduce((obj, code, i) => {
	obj[code] = i;
	return obj;
}, {});
// Tuples is a map keys by color codes (hex) with values of { r, g, b } tuples (still just objects).
const COLOR_TUPLES = {};
COLOR_CODES.forEach(hex => {
	COLOR_TUPLES[hex] = {
		r: parseInt(hex.substr(1, 2), 16),
		g: parseInt(hex.substr(3, 2), 16),
		b: parseInt(hex.substr(5, 2), 16),
	};
});

// Get a random color from the active theme palette.
function randomColorSimple() {
	const theme = COLOR_THEMES[themeSelector()] || COLOR_THEMES['royal-gold'];
	const pool = theme.colors;
	return pool[Math.random() * pool.length | 0];
}

// Get a random color, with some customization options available.
let lastColor;
function randomColor(options) {
	const notSame = options && options.notSame;
	const notColor = options && options.notColor;
	const limitWhite = options && options.limitWhite;
	let color = randomColorSimple();
	
	// limit the amount of white chosen randomly
	if (limitWhite && (color === COLOR.White || color === COLOR.WarmWhite) && Math.random() < 0.55) {
		color = randomColorSimple();
	}
	
	if (notSame) {
		let guard = 0;
		while (color === lastColor && guard++ < 8) {
			color = randomColorSimple();
		}
	}
	else if (notColor) {
		let guard = 0;
		while (color === notColor && guard++ < 8) {
			color = randomColorSimple();
		}
	}
	
	lastColor = color;
	return color;
}

function whiteOrGold() {
	return Math.random() < 0.5 ? COLOR.Gold : COLOR.White;
}


// Shell helpers
function makePistilColor(shellColor) {
	return (shellColor === COLOR.White || shellColor === COLOR.Gold) ? randomColor({ notColor: shellColor }) : whiteOrGold();
}

// Unique shell types
const crysanthemumShell = (size=1) => {
	const glitter = Math.random() < 0.25;
	const singleColor = Math.random() < 0.72;
	const color = singleColor ? randomColor({ limitWhite: true }) : [randomColor(), randomColor({ notSame: true })];
	const pistil = singleColor && Math.random() < 0.42;
	const pistilColor = pistil && makePistilColor(color);
	const secondColor = singleColor && (Math.random() < 0.2 || color === COLOR.White) ? pistilColor || randomColor({ notColor: color, limitWhite: true }) : null;
	const streamers = !pistil && color !== COLOR.White && Math.random() < 0.42;
	let starDensity = glitter ? 1.1 : 1.25;
	if (isLowQuality) starDensity *= 0.8;
	if (isHighQuality) starDensity = 1.2;
	return {
		shellSize: size,
		spreadSize: 300 + size * 100,
		starLife: 900 + size * 200,
		starDensity,
		color,
		secondColor,
		glitter: glitter ? 'light' : '',
		glitterColor: whiteOrGold(),
		pistil,
		pistilColor,
		streamers
	};
};


const ghostShell = (size=1) => {
	// Extend crysanthemum shell
	const shell = crysanthemumShell(size);
	// Ghost effect can be fast, so extend star life
	shell.starLife *= 1.5;
	// Ensure we always have a single color other than white
	let ghostColor = randomColor({ notColor: COLOR.White });
	// Always use streamers, and sometimes a pistil
	shell.streamers = true;
	const pistil = Math.random() < 0.42;
	const pistilColor = pistil && makePistilColor(ghostColor);
	// Ghost effect - transition from invisible to chosen color
	shell.color = INVISIBLE;
	shell.secondColor = ghostColor;
	// We don't want glitter to be spewed by invisible stars, and we don't currently
	// have a way to transition glitter state. So we'll disable it.
	shell.glitter = '';
	
	return shell;
};


const strobeShell = (size=1) => {
	const color = randomColor({ limitWhite: true });
	return {
		shellSize: size,
		spreadSize: 280 + size * 92,
		starLife: 1100 + size * 200,
		starLifeVariation: 0.40,
		starDensity: 1.1,
		color,
		glitter: 'light',
		glitterColor: COLOR.White,
		strobe: true,
		strobeColor: Math.random() < 0.5 ? COLOR.White : null,
		pistil: Math.random() < 0.5,
		pistilColor: makePistilColor(color)
	};
};


const palmShell = (size=1) => {
	const color = randomColor();
	const thick = Math.random() < 0.5;
	return {
		shellSize: size,
		color,
		spreadSize: 250 + size * 75,
		starDensity: thick ? 0.15 : 0.4,
		starLife: 1800 + size * 200,
		glitter: thick ? 'thick' : 'heavy'
	};
};

const ringShell = (size=1) => {
	const color = randomColor();
	const pistil = Math.random() < 0.75;
	return {
		shellSize: size,
		ring: true,
		color,
		spreadSize: 300 + size * 100,
		starLife: 900 + size * 200,
		starCount: 2.2 * PI_2 * (size+1),
		pistil,
		pistilColor: makePistilColor(color),
		glitter: !pistil ? 'light' : '',
		glitterColor: color === COLOR.Gold ? COLOR.Gold : COLOR.White,
		streamers: Math.random() < 0.3
	};
	// return Object.assign({}, defaultShell, config);
};

const crossetteShell = (size=1) => {
	const color = randomColor({ limitWhite: true });
	return {
		shellSize: size,
		spreadSize: 300 + size * 100,
		starLife: 750 + size * 160,
		starLifeVariation: 0.4,
		starDensity: 0.85,
		color,
		crossette: true,
		pistil: Math.random() < 0.5,
		pistilColor: makePistilColor(color)
	};
};

const floralShell = (size=1) => ({
	shellSize: size,
	spreadSize: 300 + size * 120,
	starDensity: 0.12,
	starLife: 500 + size * 50,
	starLifeVariation: 0.5,
	color: Math.random() < 0.65 ? 'random' : (Math.random() < 0.15 ? randomColor() : [randomColor(), randomColor({ notSame: true })]),
	floral: true
});

const fallingLeavesShell = (size=1) => ({
	shellSize: size,
	color: INVISIBLE,
	spreadSize: 300 + size * 120,
	starDensity: 0.12,
	starLife: 500 + size * 50,
	starLifeVariation: 0.5,
	glitter: 'medium',
	glitterColor: COLOR.Gold,
	fallingLeaves: true
});

const willowShell = (size=1) => ({
	shellSize: size,
	spreadSize: 300 + size * 100,
	starDensity: 0.6,
	starLife: 3000 + size * 300,
	glitter: 'willow',
	glitterColor: COLOR.Gold,
	color: INVISIBLE
});

const crackleShell = (size=1) => {
	// favor gold
	const color = Math.random() < 0.75 ? COLOR.Gold : randomColor();
	return {
		shellSize: size,
		spreadSize: 380 + size * 75,
		starDensity: isLowQuality ? 0.65 : 1,
		starLife: 600 + size * 100,
		starLifeVariation: 0.32,
		glitter: 'light',
		glitterColor: COLOR.Gold,
		color,
		crackle: true,
		pistil: Math.random() < 0.65,
		pistilColor: makePistilColor(color)
	};
};

const horsetailShell = (size=1) => {
	const color = randomColor();
	return {
		shellSize: size,
		horsetail: true,
		color,
		spreadSize: 250 + size * 38,
		starDensity: 0.9,
		starLife: 2500 + size * 300,
		glitter: 'medium',
		glitterColor: Math.random() < 0.5 ? whiteOrGold() : color,
		// Add strobe effect to white horsetails, to make them more interesting
		strobe: color === COLOR.White
	};
};

const heartShell = (size=1) => {
	const theme = COLOR_THEMES[themeSelector()] || COLOR_THEMES['royal-gold'];
	const palette = theme.colors;
	const color = palette[Math.random() * palette.length | 0];
	return {
		shellSize: size,
		heart: true,
		color,
		spreadSize: 280 + size * 95,
		starLife: 1150 + size * 180,
		starCount: Math.round(30 + size * 9),
		glitter: 'light',
		glitterColor: COLOR.Champagne,
		pistil: false
	};
};

function randomShellName() {
	const rand = Math.random();
	if (rand < 0.42) return 'Chrysanthemum';
	if (rand < 0.52) return 'Heart';
	return shellNames[(Math.random() * (shellNames.length - 1) + 1) | 0 ];
}

function randomShell(size) {
	// Special selection for codepen header.
	if (IS_HEADER) return randomFastShell()(size);
	// Normal operation
	return shellTypes[randomShellName()](size);
}

function shellFromConfig(size) {
	return shellTypes[shellNameSelector()](size);
}

// Get a random shell, not including processing intensive varients
// Note this is only random when "Random" shell is selected in config.
// Also, this does not create the shell, only returns the factory function.
const fastShellBlacklist = ['Falling Leaves', 'Floral', 'Willow'];
function randomFastShell() {
	const isRandom = shellNameSelector() === 'Random';
	let shellName = isRandom ? randomShellName() : shellNameSelector();
	if (isRandom) {
		while (fastShellBlacklist.includes(shellName)) {
			shellName = randomShellName();
		}
	}
	return shellTypes[shellName];
}


const shellTypes = {
	'Random': randomShell,
	'Crackle': crackleShell,
	'Crossette': crossetteShell,
	'Chrysanthemum': crysanthemumShell,
	'Falling Leaves': fallingLeavesShell,
	'Floral': floralShell,
	'Ghost': ghostShell,
	'Heart': heartShell,
	'Horse Tail': horsetailShell,
	'Palm': palmShell,
	'Ring': ringShell,
	'Strobe': strobeShell,
	'Willow': willowShell
};

const shellNames = Object.keys(shellTypes);

function init() {
	// Remove loading state
	document.querySelector('.loading-init').remove();
	appNodes.stageContainer.classList.remove('remove');
	
	// Populate dropdowns
	function setOptionsForSelect(node, options) {
		node.innerHTML = options.reduce((acc, opt) => acc += `<option value="${opt.value}">${opt.label}</option>`, '');
	}

	// color theme
	setOptionsForSelect(
		appNodes.colorTheme,
		Object.keys(COLOR_THEMES).map(key => ({ value: key, label: COLOR_THEMES[key].label }))
	);

	// shell type
	let options = '';
	shellNames.forEach(opt => options += `<option value="${opt}">${opt}</option>`);
	appNodes.shellType.innerHTML = options;
	// shell size
	options = '';
	['3"', '4"', '6"', '8"', '12"', '16"'].forEach((opt, i) => options += `<option value="${i}">${opt}</option>`);
	appNodes.shellSize.innerHTML = options;
	
	setOptionsForSelect(appNodes.quality, [
		{ label: 'Low', value: QUALITY_LOW },
		{ label: 'Normal', value: QUALITY_NORMAL },
		{ label: 'High', value: QUALITY_HIGH }
	]);
	
	setOptionsForSelect(appNodes.skyLighting, [
		{ label: 'None', value: SKY_LIGHT_NONE },
		{ label: 'Dim', value: SKY_LIGHT_DIM },
		{ label: 'Normal', value: SKY_LIGHT_NORMAL }
	]);
	
	// 0.9 is mobile default
	setOptionsForSelect(
		appNodes.scaleFactor,
		[0.5, 0.62, 0.75, 0.9, 1.0, 1.5, 2.0]
		.map(value => ({ value: value.toFixed(2), label: `${value*100}%` }))
	);
	
	// Begin simulation
	togglePause(false);
	
	// initial render
	renderApp(store.state);
	
	// Apply initial config
	configDidUpdate();
	
	// Initialize luxury New Year enhancements
	applyDynamicYear(getNewYearContext().displayYear);
	applyRecipientGreeting();
	initWelcomeIntro();
	initLanternModal();
	initShareModal();
	initCountdown();
}


function fitShellPositionInBoundsH(position) {
	const edge = 0.18;
	return (1 - edge*2) * position + edge;
}

function fitShellPositionInBoundsV(position) {
	return position * 0.75;
}

function getRandomShellPositionH() {
	return fitShellPositionInBoundsH(Math.random());
}

function getRandomShellPositionV() {
	return fitShellPositionInBoundsV(Math.random());
}

function getRandomShellSize() {
	const baseSize = shellSizeSelector();
	const maxVariance = Math.min(2.5, baseSize);
	const variance = Math.random() * maxVariance;
	const size = baseSize - variance;
	const height = maxVariance === 0 ? Math.random() : 1 - (variance / maxVariance);
	const centerOffset = Math.random() * (1 - height * 0.65) * 0.5;
	const x = Math.random() < 0.5 ? 0.5 - centerOffset : 0.5 + centerOffset;
	return {
		size,
		x: fitShellPositionInBoundsH(x),
		height: fitShellPositionInBoundsV(height)
	};
}


// Launches a shell from a user pointer event, based on state.config
function launchShellFromConfig(event) {
	const shell = new Shell(shellFromConfig(shellSizeSelector()));
	const w = mainStage.width;
	const h = mainStage.height;
	
	shell.launch(
		event ? event.x / w : getRandomShellPositionH(),
		event ? 1 - event.y / h : getRandomShellPositionV()
	);
}


// Sequences
// -----------

function seqRandomShell() {
	const size = getRandomShellSize();
	const shell = new Shell(shellFromConfig(size.size));
	shell.launch(size.x, size.height);
	
	let extraDelay = shell.starLife;
	if (shell.fallingLeaves) {
		extraDelay = 4600;
	}
	
	return 900 + Math.random() * 600 + extraDelay;
}

function seqRandomFastShell() {
	const shellType = randomFastShell();
	const size = getRandomShellSize();
	const shell = new Shell(shellType(size.size));
	shell.launch(size.x, size.height);
	
	let extraDelay = shell.starLife;
	
	return 900 + Math.random() * 600 + extraDelay;
}

function seqTwoRandom() {
	const size1 = getRandomShellSize();
	const size2 = getRandomShellSize();
	const shell1 = new Shell(shellFromConfig(size1.size));
	const shell2 = new Shell(shellFromConfig(size2.size));
	const leftOffset = Math.random() * 0.2 - 0.1;
	const rightOffset = Math.random() * 0.2 - 0.1;
	shell1.launch(0.3 + leftOffset, size1.height);
	setTimeout(() => {
		shell2.launch(0.7 + rightOffset, size2.height);
	}, 100);
	
	let extraDelay = Math.max(shell1.starLife, shell2.starLife);
	if (shell1.fallingLeaves || shell2.fallingLeaves) {
		extraDelay = 4600;
	}
	
	return 900 + Math.random() * 600 + extraDelay;
}

function seqTriple() {
	const shellType = randomFastShell();
	const baseSize = shellSizeSelector();
	const smallSize = Math.max(0, baseSize - 1.25);
	
	const offset = Math.random() * 0.08 - 0.04;
	const shell1 = new Shell(shellType(baseSize));
	shell1.launch(0.5 + offset, 0.7);
	
	const leftDelay = 1000 + Math.random() * 400;
	const rightDelay = 1000 + Math.random() * 400;
	
	setTimeout(() => {
		const offset = Math.random() * 0.08 - 0.04;
		const shell2 = new Shell(shellType(smallSize));
		shell2.launch(0.2 + offset, 0.1);
	}, leftDelay);
	
	setTimeout(() => {
		const offset = Math.random() * 0.08 - 0.04;
		const shell3 = new Shell(shellType(smallSize));
		shell3.launch(0.8 + offset, 0.1);
	}, rightDelay);
	
	return 4000;
}

function seqPyramid() {
	const barrageCountHalf = IS_DESKTOP ? 7 : 4;
	const largeSize = shellSizeSelector();
	const smallSize = Math.max(0, largeSize - 3);
	const randomMainShell = Math.random() < 0.78 ? crysanthemumShell : ringShell;
	const randomSpecialShell = randomShell;

	function launchShell(x, useSpecial) {
		const isRandom = shellNameSelector() === 'Random';
		let shellType = isRandom
			? useSpecial ? randomSpecialShell : randomMainShell
			: shellTypes[shellNameSelector()];
		const shell = new Shell(shellType(useSpecial ? largeSize : smallSize));
		const height = x <= 0.5 ? x / 0.5 : (1 - x) / 0.5;
		shell.launch(x, useSpecial ? 0.75 : height * 0.42);
	}
	
	let count = 0;
	let delay = 0;
	while(count <= barrageCountHalf) {
		if (count === barrageCountHalf) {
			setTimeout(() => {
				launchShell(0.5, true);
			}, delay);
		} else {
			const offset = count / barrageCountHalf * 0.5;
			const delayOffset = Math.random() * 30 + 30;
			setTimeout(() => {
				launchShell(offset, false);
			}, delay);
			setTimeout(() => {
				launchShell(1 - offset, false);
			}, delay + delayOffset);
		}
		
		count++;
		delay += 200;
	}
	
	return 3400 + barrageCountHalf * 250;
}

function seqSmallBarrage() {
	seqSmallBarrage.lastCalled = Date.now();
	const barrageCount = IS_DESKTOP ? 11 : 5;
	const specialIndex = IS_DESKTOP ? 3 : 1;
	const shellSize = Math.max(0, shellSizeSelector() - 2);
	const randomMainShell = Math.random() < 0.78 ? crysanthemumShell : ringShell;
	const randomSpecialShell = randomFastShell();
	
	// (cos(x*5π+0.5π)+1)/2 is a custom wave bounded by 0 and 1 used to set varying launch heights
	function launchShell(x, useSpecial) {
		const isRandom = shellNameSelector() === 'Random';
		let shellType = isRandom
			? useSpecial ? randomSpecialShell : randomMainShell
			: shellTypes[shellNameSelector()];
		const shell = new Shell(shellType(shellSize));
		const height = (Math.cos(x*5*Math.PI + PI_HALF) + 1) / 2;
		shell.launch(x, height * 0.75);
	}
	
	let count = 0;
	let delay = 0;
	while(count < barrageCount) {
		if (count === 0) {
			launchShell(0.5, false)
			count += 1;
		}
		else {
			const offset = (count + 1) / barrageCount / 2;
			const delayOffset = Math.random() * 30 + 30;
			const useSpecial = count === specialIndex;
			setTimeout(() => {
				launchShell(0.5 + offset, useSpecial);
			}, delay);
			setTimeout(() => {
				launchShell(0.5 - offset, useSpecial);
			}, delay + delayOffset);
			count += 2;
		}
		delay += 200;
	}
	
	return 3400 + barrageCount * 120;
}
seqSmallBarrage.cooldown = 15000;
seqSmallBarrage.lastCalled = Date.now();


const sequences = [
	seqRandomShell,
	seqTwoRandom,
	seqTriple,
	seqPyramid,
	seqSmallBarrage
];


let isFirstSeq = true;
const finaleCount = 32;
let currentFinaleCount = 0;
function startSequence() {
	if (isFirstSeq) {
		isFirstSeq = false;
		if (IS_HEADER) {
			return seqTwoRandom();
		}
		else {
			const shell = new Shell(crysanthemumShell(shellSizeSelector()));
			shell.launch(0.5, 0.5);
			return 2400;
		}
	}
	
	if (finaleSelector()) {
		seqRandomFastShell();
		if (currentFinaleCount < finaleCount) {
			currentFinaleCount++;
			return 170;
		}
		else {
			currentFinaleCount = 0;
			return 6000;
		}
	}
	
	const rand = Math.random();
	
	if (rand < 0.08 && Date.now() - seqSmallBarrage.lastCalled > seqSmallBarrage.cooldown) {
		return seqSmallBarrage();
	}
	
	if (rand < 0.1) {
		return seqPyramid();
	}
	
	if (rand < 0.6 && !IS_HEADER) {
		return seqRandomShell();
	}
	else if (rand < 0.8) {
		return seqTwoRandom();
	}
	else if (rand < 1) {
		return seqTriple();
	}
}


let activePointerCount = 0;
let isUpdatingSpeed = false;
let lastTrailSparkTime = 0;

function hideTapHint() {
	if (appNodes.tapHint) {
		appNodes.tapHint.classList.add('faded');
	}
}

function handlePointerStart(event) {
	activePointerCount++;
	hideTapHint();
	
	// When controls are hidden, tapping the top-right corner reopens settings.
	if (store.state.config.hideControls && event.y < 56 && event.x > mainStage.width - 56) {
		toggleMenu(true);
		return;
	}
	
	if (!isRunning()) return;
	
	if (updateSpeedFromEvent(event)) {
		isUpdatingSpeed = true;
	}
	else if (event.onCanvas) {
		haptic(10);
		launchShellFromConfig(event);
	}
}

function handlePointerEnd(event) {
	activePointerCount--;
	isUpdatingSpeed = false;
}

function handlePointerMove(event) {
	if (!isRunning()) return;
	
	if (isUpdatingSpeed) {
		updateSpeedFromEvent(event);
		return;
	}
	
	// Subtle golden cursor / touch sparkle trail
	if (!isLowQuality && event.onCanvas) {
		const now = performance.now();
		if (now - lastTrailSparkTime > 26) {
			lastTrailSparkTime = now;
			const scaleFactor = scaleFactorSelector();
			const sx = event.x / scaleFactor;
			const sy = event.y / scaleFactor;
			Spark.add(
				sx,
				sy,
				Math.random() < 0.5 ? COLOR.Gold : COLOR.Champagne,
				Math.random() * PI_2,
				0.25 + Math.random() * 0.55,
				260 + Math.random() * 200
			);
		}
	}
}

function handleKeydown(event) {
	const tag = event.target && event.target.tagName;
	const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
	
	// Esc closes modals in priority order
	if (event.keyCode === 27) {
		if (store.state.openHelpTopic) {
			store.setState({ openHelpTopic: null });
		} else if (store.state.lanternOpen) {
			toggleLantern(false);
		} else if (store.state.shareOpen) {
			toggleShare(false);
		} else if (store.state.menuOpen) {
			toggleMenu(false);
		}
		return;
	}
	
	if (isTyping) return;
	
	// P
	if (event.keyCode === 80) {
		togglePause();
	}
	// O
	else if (event.keyCode === 79) {
		toggleMenu();
	}
	// S (Share)
	else if (event.keyCode === 83) {
		toggleShare(true);
	}
	// W (Wish Lantern)
	else if (event.keyCode === 87) {
		toggleLantern(true);
	}
	// F (Grand Finale)
	else if (event.keyCode === 70) {
		triggerGrandFinale();
	}
}

mainStage.addEventListener('pointerstart', handlePointerStart);
mainStage.addEventListener('pointerend', handlePointerEnd);
mainStage.addEventListener('pointermove', handlePointerMove);
window.addEventListener('keydown', handleKeydown);


// Preload photorealistic lantern & moon sprites (transparent alpha PNGs)
const lanternSprite = new Image();
lanternSprite.src = './lantern-real.png';
const moonSprite = new Image();
moonSprite.src = './moon-real.png';

// Twinkling stars, golden bokeh, smoke haze, shooting stars & hybrid photorealistic lanterns
const skyBackdrop = {
	ctx: appNodes.skyCanvas ? appNodes.skyCanvas.getContext('2d') : null,
	width: 0,
	height: 0,
	dpr: 1,
	stars: [],
	bokeh: [],
	shootingStars: [],
	smokeClouds: [],
	ambientLanterns: [],
	lanterns: [],
	lanternEmbers: [],
	nextShootTime: 3500 + Math.random() * 4000,
	
	resize(w, h) {
		if (!this.ctx || !appNodes.skyCanvas) return;
		this.dpr = Math.min(window.devicePixelRatio || 1, 2);
		this.width = w;
		this.height = h;
		appNodes.skyCanvas.width = Math.floor(w * this.dpr);
		appNodes.skyCanvas.height = Math.floor(h * this.dpr);
		appNodes.skyCanvas.style.width = w + 'px';
		appNodes.skyCanvas.style.height = h + 'px';
		this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
		
		const count = Math.min(170, Math.max(60, Math.floor((w * h) / 8500)));
		const starPalette = ['#ffffff', '#fff6dd', '#dcebff', '#ffe7a6'];
		this.stars = [];
		for (let i = 0; i < count; i++) {
			const bright = Math.random() < 0.1;
			this.stars.push({
				x: Math.random() * w,
				y: Math.random() * h * 0.85,
				r: bright ? 1.4 + Math.random() * 0.9 : 0.45 + Math.random() * 0.95,
				alpha: 0.25 + Math.random() * 0.65,
				phase: Math.random() * PI_2,
				speed: 0.7 + Math.random() * 1.9,
				color: starPalette[Math.random() * starPalette.length | 0],
				glint: bright
			});
		}
		
		// Soft drifting warm golden bokeh motes for subtle depth
		const bokehCount = IS_MOBILE ? 9 : 18;
		this.bokeh = [];
		for (let i = 0; i < bokehCount; i++) {
			this.bokeh.push({
				x: Math.random() * w,
				y: Math.random() * h,
				r: 16 + Math.random() * 34,
				vy: 6 + Math.random() * 12,
				driftPhase: Math.random() * PI_2,
				driftSpeed: 0.25 + Math.random() * 0.45,
				alpha: 0.025 + Math.random() * 0.045,
				hue: Math.random() < 0.65 ? '255, 214, 120' : '255, 240, 195'
			});
		}
		
		// Distant Yee Peng ambient festival lanterns for depth
		const ambCount = IS_MOBILE ? 2 : 4;
		this.ambientLanterns = [];
		for (let i = 0; i < ambCount; i++) {
			this.ambientLanterns.push({
				x: Math.random() * w,
				y: h * (0.28 + Math.random() * 0.58),
				vy: 7 + Math.random() * 7,
				swayPhase: Math.random() * PI_2,
				swaySpeed: 0.35 + Math.random() * 0.35,
				swayAmp: 6 + Math.random() * 8,
				scale: 0.22 + Math.random() * 0.16,
				alpha: 0.38 + Math.random() * 0.26,
				flickerPhase: Math.random() * PI_2
			});
		}
	},
	
	spawnSmoke(stageX, stageY, radius, hexColor) {
		if (!this.ctx || isLowQuality) return;
		const sf = scaleFactorSelector();
		const x = stageX * sf;
		const y = stageY * sf;
		const tuple = (hexColor && COLOR_TUPLES[hexColor]) ? COLOR_TUPLES[hexColor] : { r: 255, g: 210, b: 145 };
		this.smokeClouds.push({
			x,
			y,
			vx: (Math.random() - 0.5) * 14,
			vy: -(6 + Math.random() * 8),
			r: Math.max(24, radius * 0.65 * sf),
			grow: 22 + Math.random() * 14,
			life: 0,
			maxLife: 2400 + Math.random() * 1100,
			rCol: tuple.r,
			gCol: tuple.g,
			bCol: tuple.b
		});
		if (this.smokeClouds.length > 14) {
			this.smokeClouds.shift();
		}
	},
	
	spawnShootingStar() {
		const startX = this.width * (0.15 + Math.random() * 0.75);
		const startY = this.height * (0.04 + Math.random() * 0.28);
		const angle = Math.PI * (0.72 + Math.random() * 0.14);
		const speed = 420 + Math.random() * 240;
		this.shootingStars.push({
			x: startX,
			y: startY,
			vx: Math.cos(angle) * speed,
			vy: Math.sin(angle) * speed,
			life: 0,
			maxLife: 650 + Math.random() * 450,
			length: 90 + Math.random() * 75
		});
	},
	
	spawnLantern(wishText) {
		const cleanText = String(wishText || '').trim().slice(0, 42);
		const margin = IS_MOBILE ? 0.22 : 0.18;
		const startX = this.width * (margin + Math.random() * (1 - margin * 2));
		this.lanterns.push({
			x: startX,
			y: this.height - (IS_MOBILE ? 72 : 96),
			age: 0,
			vy: 0,
			targetVy: 26 + Math.random() * 11,
			swayPhase: Math.random() * PI_2,
			swaySpeed: 0.65 + Math.random() * 0.35,
			swayAmp: 12 + Math.random() * 12,
			baseScale: IS_MOBILE ? 0.88 + Math.random() * 0.16 : 0.96 + Math.random() * 0.2,
			flickerPhase: Math.random() * PI_2,
			emberTimer: 0,
			wish: cleanText
		});
		if (this.lanterns.length > 8) {
			this.lanterns.shift();
		}
	},
	
	update(timeStep) {
		if (!this.ctx) return;
		this.nextShootTime -= timeStep;
		if (this.nextShootTime <= 0 && !isLowQuality) {
			this.spawnShootingStar();
			this.nextShootTime = 5500 + Math.random() * 6500;
		}
		
		const dt = timeStep / 1000;
		
		for (let i = 0; i < this.bokeh.length; i++) {
			const b = this.bokeh[i];
			b.y -= b.vy * dt;
			b.driftPhase += b.driftSpeed * dt;
			b.x += Math.sin(b.driftPhase) * 6 * dt;
			if (b.y < -b.r * 2) {
				b.y = this.height + b.r * 2;
				b.x = Math.random() * this.width;
			}
		}
		
		for (let i = this.smokeClouds.length - 1; i >= 0; i--) {
			const sm = this.smokeClouds[i];
			sm.life += timeStep;
			sm.x += sm.vx * dt;
			sm.y += sm.vy * dt;
			sm.r += sm.grow * dt;
			if (sm.life >= sm.maxLife) {
				this.smokeClouds.splice(i, 1);
			}
		}
		
		for (let i = this.shootingStars.length - 1; i >= 0; i--) {
			const s = this.shootingStars[i];
			s.life += timeStep;
			s.x += s.vx * dt;
			s.y += s.vy * dt;
			if (s.life >= s.maxLife || s.x < -200 || s.x > this.width + 200 || s.y > this.height) {
				this.shootingStars.splice(i, 1);
			}
		}
		
		if (!isLowQuality) {
			for (let i = 0; i < this.ambientLanterns.length; i++) {
				const a = this.ambientLanterns[i];
				a.y -= a.vy * dt;
				a.swayPhase += a.swaySpeed * dt;
				a.flickerPhase += 4.5 * dt;
				a.x += Math.sin(a.swayPhase) * a.swayAmp * dt;
				if (a.y < -80) {
					a.y = this.height - 60;
					a.x = Math.random() * this.width;
				}
			}
		}
		
		for (let i = this.lanterns.length - 1; i >= 0; i--) {
			const l = this.lanterns[i];
			l.age += dt;
			// Smooth buoyancy acceleration from launch
			l.vy += (l.targetVy - l.vy) * Math.min(1, dt * 1.4);
			l.y -= l.vy * dt;
			l.swayPhase += l.swaySpeed * dt;
			l.flickerPhase += 7.2 * dt;
			const windVx = Math.sin(l.swayPhase) * l.swayAmp;
			l.x += windVx * dt;
			
			// Subtle curling ember sparks released from the open bottom rim
			l.emberTimer -= timeStep;
			if (l.emberTimer <= 0 && !isLowQuality) {
				l.emberTimer = 95 + Math.random() * 140;
				const progress = MyMath.clamp(1 - l.y / Math.max(1, this.height), 0, 1);
				const sc = l.baseScale * (1 - progress * 0.42);
				this.lanternEmbers.push({
					x: l.x + (Math.random() - 0.5) * 14 * sc,
					y: l.y + 32 * sc,
					vx: windVx * 0.35 + (Math.random() - 0.5) * 16,
					vy: 14 + Math.random() * 20,
					r: 0.9 + Math.random() * 1.3,
					life: 0,
					maxLife: 700 + Math.random() * 600
				});
			}
			
			if (l.y < -170) {
				this.lanterns.splice(i, 1);
			}
		}
		
		for (let i = this.lanternEmbers.length - 1; i >= 0; i--) {
			const e = this.lanternEmbers[i];
			e.life += timeStep;
			e.x += e.vx * dt;
			e.y += e.vy * dt;
			e.vy *= 0.985;
			if (e.life >= e.maxLife) {
				this.lanternEmbers.splice(i, 1);
			}
		}
	},
	
	drawLanternSprite(ctx, w, h, flicker, isAmbient) {
		const hasImg = lanternSprite.complete && lanternSprite.naturalWidth > 0;
		if (hasImg) {
			ctx.drawImage(lanternSprite, -w / 2, -h / 2, w, h);
		} else {
			// Graceful fallback if image hasn't finished loading yet
			const bodyGrad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
			bodyGrad.addColorStop(0, '#c65a24');
			bodyGrad.addColorStop(0.55, '#ffab47');
			bodyGrad.addColorStop(1, '#fff3b8');
			ctx.fillStyle = bodyGrad;
			ctx.beginPath();
			ctx.moveTo(-w * 0.4, -h * 0.48);
			ctx.quadraticCurveTo(-w * 0.58, -h * 0.04, -w * 0.35, h * 0.46);
			ctx.lineTo(w * 0.35, h * 0.46);
			ctx.quadraticCurveTo(w * 0.58, -h * 0.04, w * 0.4, -h * 0.48);
			ctx.closePath();
			ctx.fill();
		}
		
		// Live animated inner flame shimmer right inside the open wire base
		if (!isAmbient) {
			ctx.save();
			ctx.globalCompositeOperation = 'lighter';
			const fy = h * 0.34;
			const flameR = w * (0.28 + 0.08 * flicker);
			const fGrad = ctx.createRadialGradient(0, fy, 1, 0, fy, flameR);
			fGrad.addColorStop(0, `rgba(255, 252, 224, ${0.46 * flicker})`);
			fGrad.addColorStop(0.42, `rgba(255, 178, 62, ${0.26 * flicker})`);
			fGrad.addColorStop(1, 'rgba(255, 120, 20, 0)');
			ctx.fillStyle = fGrad;
			ctx.beginPath();
			ctx.arc(0, fy, flameR, 0, PI_2);
			ctx.fill();
			
			// Subtle breathing paper warmth pulse across center belly
			const bellyGrad = ctx.createRadialGradient(0, h * 0.14, 2, 0, h * 0.14, w * 0.52);
			bellyGrad.addColorStop(0, `rgba(255, 210, 110, ${0.14 * flicker})`);
			bellyGrad.addColorStop(1, 'rgba(255, 160, 50, 0)');
			ctx.fillStyle = bellyGrad;
			ctx.beginPath();
			ctx.arc(0, h * 0.14, w * 0.52, 0, PI_2);
			ctx.fill();
			ctx.restore();
		}
	},
	
	render(nowSec) {
		if (!this.ctx) return;
		const ctx = this.ctx;
		ctx.clearRect(0, 0, this.width, this.height);
		
		// Drifting golden bokeh behind stars/fireworks
		if (!isLowQuality) {
			for (let i = 0; i < this.bokeh.length; i++) {
				const b = this.bokeh[i];
				const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
				g.addColorStop(0, `rgba(${b.hue}, ${b.alpha})`);
				g.addColorStop(1, `rgba(${b.hue}, 0)`);
				ctx.fillStyle = g;
				ctx.beginPath();
				ctx.arc(b.x, b.y, b.r, 0, PI_2);
				ctx.fill();
			}
		}
		
		// Subtle firework smoke haze illuminated by each burst's color
		if (!isLowQuality && this.smokeClouds.length) {
			for (let i = 0; i < this.smokeClouds.length; i++) {
				const sm = this.smokeClouds[i];
				const p = sm.life / sm.maxLife;
				const alpha = Math.sin(p * Math.PI) * 0.085 * (1 - p * 0.35);
				const g = ctx.createRadialGradient(sm.x, sm.y, 0, sm.x, sm.y, sm.r);
				g.addColorStop(0, `rgba(${Math.round(sm.rCol * 0.72 + 50)}, ${Math.round(sm.gCol * 0.72 + 50)}, ${Math.round(sm.bCol * 0.72 + 55)}, ${alpha})`);
				g.addColorStop(0.55, `rgba(110, 120, 150, ${alpha * 0.45})`);
				g.addColorStop(1, 'rgba(60, 70, 95, 0)');
				ctx.fillStyle = g;
				ctx.beginPath();
				ctx.arc(sm.x, sm.y, sm.r, 0, PI_2);
				ctx.fill();
			}
		}
		
		for (let i = 0; i < this.stars.length; i++) {
			const st = this.stars[i];
			const twinkle = 0.58 + 0.42 * Math.sin(nowSec * st.speed + st.phase);
			ctx.globalAlpha = st.alpha * twinkle;
			ctx.fillStyle = st.color;
			ctx.beginPath();
			ctx.arc(st.x, st.y, st.r, 0, PI_2);
			ctx.fill();
			
			if (st.glint && twinkle > 0.78) {
				const len = st.r * 3.8;
				ctx.strokeStyle = st.color;
				ctx.lineWidth = 0.7;
				ctx.beginPath();
				ctx.moveTo(st.x - len, st.y);
				ctx.lineTo(st.x + len, st.y);
				ctx.moveTo(st.x, st.y - len);
				ctx.lineTo(st.x, st.y + len);
				ctx.stroke();
			}
		}
		
		ctx.globalAlpha = 1;
		for (let i = 0; i < this.shootingStars.length; i++) {
			const s = this.shootingStars[i];
			const progress = s.life / s.maxLife;
			const fade = Math.sin(progress * Math.PI);
			const norm = Math.hypot(s.vx, s.vy) || 1;
			const tx = s.x - (s.vx / norm) * s.length;
			const ty = s.y - (s.vy / norm) * s.length;
			const grad = ctx.createLinearGradient(s.x, s.y, tx, ty);
			grad.addColorStop(0, `rgba(255, 245, 200, ${0.9 * fade})`);
			grad.addColorStop(0.35, `rgba(255, 215, 110, ${0.42 * fade})`);
			grad.addColorStop(1, 'rgba(255, 215, 110, 0)');
			ctx.strokeStyle = grad;
			ctx.lineWidth = 1.6;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(s.x, s.y);
			ctx.lineTo(tx, ty);
			ctx.stroke();
		}
		
		// Ambient distant festival sky lanterns (depth atmosphere)
		if (!isLowQuality) {
			for (let i = 0; i < this.ambientLanterns.length; i++) {
				const a = this.ambientLanterns[i];
				const fl = 0.85 + 0.15 * Math.sin(a.flickerPhase);
				const w = 52 * a.scale;
				const h = 73 * a.scale;
				const tilt = Math.sin(a.swayPhase) * 0.06;
				const altFade = MyMath.clamp((a.y + 40) / 140, 0, 1);
				ctx.save();
				ctx.translate(a.x, a.y);
				ctx.rotate(tilt);
				ctx.globalAlpha = a.alpha * altFade * fl;
				const halo = ctx.createRadialGradient(0, 0, 1, 0, 0, w * 2.1);
				halo.addColorStop(0, 'rgba(255, 185, 70, 0.34)');
				halo.addColorStop(1, 'rgba(255, 130, 35, 0)');
				ctx.fillStyle = halo;
				ctx.beginPath();
				ctx.arc(0, 0, w * 2.1, 0, PI_2);
				ctx.fill();
				this.drawLanternSprite(ctx, w, h, fl, true);
				ctx.restore();
			}
		}
		
		// Curling glowing ember sparks below hero lanterns
		for (let i = 0; i < this.lanternEmbers.length; i++) {
			const e = this.lanternEmbers[i];
			const p = e.life / e.maxLife;
			ctx.globalAlpha = (1 - p) * 0.88;
			ctx.fillStyle = p < 0.35 ? '#fff0b3' : '#ff9830';
			ctx.beginPath();
			ctx.arc(e.x, e.y, e.r * (1 - p * 0.45), 0, PI_2);
			ctx.fill();
		}
		ctx.globalAlpha = 1;
		
		// Hero photorealistic floating wish lanterns
		for (let i = 0; i < this.lanterns.length; i++) {
			const l = this.lanterns[i];
			const flicker = 0.86 + 0.14 * Math.sin(l.flickerPhase) * (0.85 + 0.15 * Math.cos(l.flickerPhase * 2.3));
			const progress = MyMath.clamp(1 - l.y / Math.max(1, this.height), 0, 1);
			const persp = l.baseScale * (1 - progress * 0.42);
			const fadeIn = MyMath.clamp(l.age / 0.6, 0, 1);
			const fadeOut = MyMath.clamp((l.y + 110) / 140, 0, 1);
			const w = 58 * persp;
			const h = 82 * persp;
			const tilt = Math.sin(l.swayPhase) * 0.085;
			
			ctx.save();
			ctx.translate(l.x, l.y);
			ctx.rotate(tilt);
			ctx.globalAlpha = fadeIn * fadeOut;
			
			// Wide warm atmospheric golden sky bloom
			const halo = ctx.createRadialGradient(0, h * 0.12, 4, 0, h * 0.12, w * 2.6 * flicker);
			halo.addColorStop(0, 'rgba(255, 200, 95, 0.36)');
			halo.addColorStop(0.4, 'rgba(255, 145, 45, 0.14)');
			halo.addColorStop(1, 'rgba(255, 110, 20, 0)');
			ctx.fillStyle = halo;
			ctx.beginPath();
			ctx.arc(0, h * 0.12, w * 2.6 * flicker, 0, PI_2);
			ctx.fill();
			
			// Photorealistic lantern sprite + live animated flame shimmer
			this.drawLanternSprite(ctx, w, h, flicker, false);
			ctx.restore();
			
			// Hanging translucent golden wish tag (stays level beneath the bamboo rim)
			if (l.wish) {
				ctx.save();
				ctx.translate(l.x - Math.sin(tilt) * (h * 0.48), l.y + Math.cos(tilt) * (h * 0.48));
				ctx.globalAlpha = fadeIn * fadeOut * (1 - progress * 0.25);
				
				// Delicate vertical golden thread
				ctx.strokeStyle = 'rgba(255, 224, 150, 0.42)';
				ctx.lineWidth = 0.9;
				ctx.beginPath();
				ctx.moveTo(0, 0);
				ctx.lineTo(0, 11);
				ctx.stroke();
				
				ctx.font = '400 11.5px Poppins, Arial, sans-serif';
				const textW = Math.min(220, ctx.measureText(l.wish).width);
				const pillW = textW + 18;
				const pillH = 22;
				const px = -pillW / 2;
				const py = 11;
				ctx.fillStyle = 'rgba(8, 12, 26, 0.62)';
				ctx.strokeStyle = 'rgba(255, 214, 120, 0.36)';
				ctx.lineWidth = 1;
				ctx.beginPath();
				if (ctx.roundRect) {
					ctx.roundRect(px, py, pillW, pillH, 11);
				} else {
					ctx.rect(px, py, pillW, pillH);
				}
				ctx.fill();
				ctx.stroke();
				
				ctx.textAlign = 'center';
				ctx.textBaseline = 'middle';
				ctx.fillStyle = 'rgba(255, 245, 215, 0.95)';
				ctx.fillText(l.wish, 0, py + pillH / 2 + 0.5, 206);
				ctx.restore();
			}
		}
	}
};

// Shimmering harbor water reflection strip
const waterReflection = {
	ctx: appNodes.waterCanvas ? appNodes.waterCanvas.getContext('2d') : null,
	width: 0,
	height: 0,
	dpr: 1,
	columns: [],
	
	resize(w) {
		if (!this.ctx || !appNodes.waterCanvas) return;
		const rect = appNodes.waterCanvas.getBoundingClientRect();
		const h = Math.max(26, Math.round(rect.height || 38));
		this.dpr = Math.min(window.devicePixelRatio || 1, 2);
		this.width = w;
		this.height = h;
		appNodes.waterCanvas.width = Math.floor(w * this.dpr);
		appNodes.waterCanvas.height = Math.floor(h * this.dpr);
		this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
		
		this.columns = [];
		const colCount = Math.min(48, Math.max(22, Math.floor(w / 34)));
		for (let i = 0; i < colCount; i++) {
			this.columns.push({
				x: (i + Math.random() * 0.8) / colCount,
				phase: Math.random() * PI_2,
				speed: 1.2 + Math.random() * 1.8,
				w: 14 + Math.random() * 28,
				warm: Math.random() < 0.72
			});
		}
	},
	
	render(nowSec) {
		if (!this.ctx) return;
		const ctx = this.ctx;
		const w = this.width;
		const h = this.height;
		
		const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
		baseGrad.addColorStop(0, '#091024');
		baseGrad.addColorStop(1, '#02040a');
		ctx.fillStyle = baseGrad;
		ctx.fillRect(0, 0, w, h);
		
		// Reflect active firework sky illumination subtly on water
		const r = Math.min(255, currentSkyColor.r * 2.2 | 0);
		const g = Math.min(255, currentSkyColor.g * 2.2 | 0);
		const b = Math.min(255, currentSkyColor.b * 2.2 | 0);
		if (skyLightingSelector() !== SKY_LIGHT_NONE && (r + g + b) > 6) {
			const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
			skyGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.34)`);
			skyGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.04)`);
			ctx.fillStyle = skyGrad;
			ctx.fillRect(0, 0, w, h);
		}
		
		// Rippling golden city light glints
		for (let i = 0; i < this.columns.length; i++) {
			const c = this.columns[i];
			const shimmer = 0.35 + 0.65 * Math.abs(Math.sin(nowSec * c.speed + c.phase));
			const cx = c.x * w + Math.sin(nowSec * 1.4 + c.phase) * 5;
			const bands = 3;
			for (let j = 0; j < bands; j++) {
				const by = 4 + j * ((h - 8) / bands);
				const bw = c.w * (1 - j * 0.2) * (0.7 + 0.3 * shimmer);
				ctx.fillStyle = c.warm
					? `rgba(255, 214, 128, ${0.14 * shimmer * (1 - j * 0.22)})`
					: `rgba(180, 215, 255, ${0.09 * shimmer * (1 - j * 0.22)})`;
				ctx.fillRect(cx - bw / 2, by, bw, 1.8);
			}
		}
	}
};

// Account for window resize and custom scale changes.
function handleResize() {
	const w = window.innerWidth;
	const h = window.innerHeight;
	// Try to adopt screen size, heeding maximum sizes specified
	const containerW = Math.min(w, MAX_WIDTH);
	// On small screens, use full device height
	const containerH = w <= 420 ? h : Math.min(h, MAX_HEIGHT);
	appNodes.stageContainer.style.width = containerW + 'px';
	appNodes.stageContainer.style.height = containerH + 'px';
	stages.forEach(stage => stage.resize(containerW, containerH));
	skyBackdrop.resize(containerW, containerH);
	waterReflection.resize(containerW);
	// Account for scale
	const scaleFactor = scaleFactorSelector();
	stageW = containerW / scaleFactor;
	stageH = containerH / scaleFactor;
}

// Compute initial dimensions
handleResize();

window.addEventListener('resize', handleResize);


// Dynamic globals
let currentFrame = 0;
let speedBarOpacity = 0;
let autoLaunchTime = 0;

function updateSpeedFromEvent(event) {
	if (isUpdatingSpeed || event.y >= mainStage.height - 44) {
		// On phones it's hard to hit the edge pixels in order to set speed at 0 or 1, so some padding is provided to make that easier.
		const edge = 16;
		const newSpeed = (event.x - edge) / (mainStage.width - edge * 2);
		simSpeed = Math.min(Math.max(newSpeed, 0), 1);
		// show speed bar after an update
		speedBarOpacity = 1;
		// If we updated the speed, return true
		return true;
	}
	// Return false if the speed wasn't updated
	return false;
}


// Extracted function to keep `update()` optimized
function updateGlobals(timeStep, lag) {
	currentFrame++;
	
	// Always try to fade out speed bar
	if (!isUpdatingSpeed) {
	speedBarOpacity -= lag / 30; // half a second
		if (speedBarOpacity < 0) {
			speedBarOpacity = 0;
		}
	}
	
	// auto launch shells
	if (store.state.config.autoLaunch) {
		autoLaunchTime -= timeStep;
		if (autoLaunchTime <= 0) {
			autoLaunchTime = startSequence() * 1.25;
		}
	}
}


function update(frameTime, lag) {
	if (!isRunning()) return;
	
	const width = stageW;
	const height = stageH;
	const timeStep = frameTime * simSpeed;
	const speed = simSpeed * lag;
	
	updateGlobals(timeStep, lag);
	skyBackdrop.update(timeStep);
	
	const starDrag = 1 - (1 - Star.airDrag) * speed;
	const starDragHeavy = 1 - (1 - Star.airDragHeavy) * speed;
	const sparkDrag = 1 - (1 - Spark.airDrag) * speed;
	const gAcc = timeStep / 1000 * GRAVITY;
	COLOR_CODES_W_INVIS.forEach(color => {
		// Stars
		const stars = Star.active[color];
		for (let i=stars.length-1; i>=0; i=i-1) {
			const star = stars[i];
			// Only update each star once per frame. Since color can change, it's possible a star could update twice without this, leading to a "jump".
			if (star.updateFrame === currentFrame) {
				continue;
			}
			star.updateFrame = currentFrame;
			
			star.life -= timeStep;
			if (star.life <= 0) {
				stars.splice(i, 1);
				Star.returnInstance(star);
			} else {
				const burnRate = Math.pow(star.life / star.fullLife, 0.5);
				const burnRateInverse = 1 - burnRate;

				star.prevX = star.x;
				star.prevY = star.y;
				star.x += star.speedX * speed;
				star.y += star.speedY * speed;
				// Apply air drag if star isn't "heavy". The heavy property is used for the shell comets.
				if (!star.heavy) {
					star.speedX *= starDrag;
					star.speedY *= starDrag;
				}
				else {
					star.speedX *= starDragHeavy;
					star.speedY *= starDragHeavy;
				}
				star.speedY += gAcc;
				
				if (star.spinRadius) {
					star.spinAngle += star.spinSpeed * speed;
					star.x += Math.sin(star.spinAngle) * star.spinRadius * speed;
					star.y += Math.cos(star.spinAngle) * star.spinRadius * speed;
				}
				
				if (star.sparkFreq) {
					star.sparkTimer -= timeStep;
					while (star.sparkTimer < 0) {
						star.sparkTimer += star.sparkFreq * 0.75 + star.sparkFreq * burnRateInverse * 4;
						Spark.add(
							star.x,
							star.y,
							star.sparkColor,
							Math.random() * PI_2,
							Math.random() * star.sparkSpeed * burnRate,
							star.sparkLife * 0.8 + Math.random() * star.sparkLifeVariation * star.sparkLife
						);
					}
				}
				
				// Handle star transitions
				if (star.life < star.transitionTime) {
					if (star.secondColor && !star.colorChanged) {
						star.colorChanged = true;
						star.color = star.secondColor;
						stars.splice(i, 1);
						Star.active[star.secondColor].push(star);
						if (star.secondColor === INVISIBLE) {
							star.sparkFreq = 0;
						}
					}
					
					if (star.strobe) {
						// Strobes in the following pattern: on:off:off:on:off:off in increments of `strobeFreq` ms.
						star.visible = Math.floor(star.life / star.strobeFreq) % 3 === 0;
					}
				}
			}
		}
											
		// Sparks
		const sparks = Spark.active[color];
		for (let i=sparks.length-1; i>=0; i=i-1) {
			const spark = sparks[i];
			spark.life -= timeStep;
			if (spark.life <= 0) {
				sparks.splice(i, 1);
				Spark.returnInstance(spark);
			} else {
				spark.prevX = spark.x;
				spark.prevY = spark.y;
				spark.x += spark.speedX * speed;
				spark.y += spark.speedY * speed;
				spark.speedX *= sparkDrag;
				spark.speedY *= sparkDrag;
				spark.speedY += gAcc;
			}
		}
	});
	
	render(speed);
}

function render(speed) {
	const { dpr } = mainStage;
	const width = stageW;
	const height = stageH;
	const trailsCtx = trailsStage.ctx;
	const mainCtx = mainStage.ctx;
	
	if (skyLightingSelector() !== SKY_LIGHT_NONE) {
		colorSky(speed);
	}
	const nowSec = performance.now() / 1000;
	skyBackdrop.render(nowSec);
	waterReflection.render(nowSec);
	
	// Account for high DPI screens, and custom scale factor.
	const scaleFactor = scaleFactorSelector();
	trailsCtx.scale(dpr * scaleFactor, dpr * scaleFactor);
	mainCtx.scale(dpr * scaleFactor, dpr * scaleFactor);
	
	trailsCtx.globalCompositeOperation = 'source-over';
	trailsCtx.fillStyle = `rgba(0, 0, 0, ${store.state.config.longExposure ? 0.0025 : 0.175 * speed})`;
	trailsCtx.fillRect(0, 0, width, height);
	
	mainCtx.clearRect(0, 0, width, height);
	
	// Draw queued burst flashes
	// These must also be drawn using source-over due to Safari. Seems rendering the gradients using lighten draws large black boxes instead.
	// Thankfully, these burst flashes look pretty much the same either way.
	while (BurstFlash.active.length) {
		const bf = BurstFlash.active.pop();
		
		const burstGradient = trailsCtx.createRadialGradient(bf.x, bf.y, 0, bf.x, bf.y, bf.radius);
		burstGradient.addColorStop(0.024, 'rgba(255, 255, 255, 1)');
		burstGradient.addColorStop(0.125, 'rgba(255, 160, 20, 0.2)');
		burstGradient.addColorStop(0.32, 'rgba(255, 140, 20, 0.11)');
		burstGradient.addColorStop(1, 'rgba(255, 120, 20, 0)');
		trailsCtx.fillStyle = burstGradient;
		trailsCtx.fillRect(bf.x - bf.radius, bf.y - bf.radius, bf.radius * 2, bf.radius * 2);
		
		BurstFlash.returnInstance(bf);
	}
	
	// Remaining drawing on trails canvas will use 'lighten' blend mode
	trailsCtx.globalCompositeOperation = 'lighten';
	
	// Draw stars
	trailsCtx.lineWidth = Star.drawWidth;
	trailsCtx.lineCap = isLowQuality ? 'square' : 'round';
	mainCtx.strokeStyle = '#fff';
  mainCtx.lineWidth = 1;
	mainCtx.beginPath();
	COLOR_CODES.forEach(color => {
		const stars = Star.active[color];
		trailsCtx.strokeStyle = color;
		trailsCtx.beginPath();
		stars.forEach(star => {
			if (star.visible) {
				trailsCtx.moveTo(star.x, star.y);
				trailsCtx.lineTo(star.prevX, star.prevY);
				mainCtx.moveTo(star.x, star.y);
				mainCtx.lineTo(star.x - star.speedX * 1.6, star.y - star.speedY * 1.6);
			}
		});
		trailsCtx.stroke();
	});
	mainCtx.stroke();

	// Draw sparks
	trailsCtx.lineWidth = Spark.drawWidth;
	trailsCtx.lineCap = 'butt';
	COLOR_CODES.forEach(color => {
		const sparks = Spark.active[color];
		trailsCtx.strokeStyle = color;
		trailsCtx.beginPath();
		sparks.forEach(spark => {
			trailsCtx.moveTo(spark.x, spark.y);
			trailsCtx.lineTo(spark.prevX, spark.prevY);
		});
		trailsCtx.stroke();
	});
	
	
	// Render speed bar if visible
	if (speedBarOpacity) {
		const speedBarHeight = 6;
		mainCtx.globalAlpha = speedBarOpacity;
		mainCtx.fillStyle = COLOR.Blue;
		mainCtx.fillRect(0, height - speedBarHeight, width * simSpeed, speedBarHeight);
		mainCtx.globalAlpha = 1;
	}
	
	
	trailsCtx.setTransform(1, 0, 0, 1, 0, 0);
	mainCtx.setTransform(1, 0, 0, 1, 0, 0);
}


// Draw colored overlay based on combined brightness of stars (light up the sky!)
// Note: this is applied to the canvas container's background-color, so it's behind the particles
const currentSkyColor = { r: 0, g: 0, b: 0 };
const targetSkyColor = { r: 0, g: 0, b: 0 };
function colorSky(speed) {
	// The maximum r, g, or b value that will be used (255 would represent no maximum)
	const maxSkySaturation = skyLightingSelector() * 15;
	// How many stars are required in total to reach maximum sky brightness
	const maxStarCount = 500;
	let totalStarCount = 0;
	// Initialize sky as black
	targetSkyColor.r = 0;
	targetSkyColor.g = 0;
	targetSkyColor.b = 0;
	// Add each known color to sky, multiplied by particle count of that color. This will put RGB values wildly out of bounds, but we'll scale them back later.
	// Also add up total star count.
	COLOR_CODES.forEach(color => {
		const tuple = COLOR_TUPLES[color];
		const count =  Star.active[color].length;
		totalStarCount += count;
		targetSkyColor.r += tuple.r * count;
		targetSkyColor.g += tuple.g * count;
		targetSkyColor.b += tuple.b * count;
	});
	
	// Clamp intensity at 1.0, and map to a custom non-linear curve. This allows few stars to perceivably light up the sky, while more stars continue to increase the brightness but at a lesser rate. This is more inline with humans' non-linear brightness perception.
	const intensity = Math.pow(Math.min(1, totalStarCount / maxStarCount), 0.3);
	// Figure out which color component has the highest value, so we can scale them without affecting the ratios.
	// Prevent 0 from being used, so we don't divide by zero in the next step.
	const maxColorComponent = Math.max(1, targetSkyColor.r, targetSkyColor.g, targetSkyColor.b);
	// Scale all color components to a max of `maxSkySaturation`, and apply intensity.
	targetSkyColor.r = targetSkyColor.r / maxColorComponent * maxSkySaturation * intensity;
	targetSkyColor.g = targetSkyColor.g / maxColorComponent * maxSkySaturation * intensity;
	targetSkyColor.b = targetSkyColor.b / maxColorComponent * maxSkySaturation * intensity;
	
	// Animate changes to color to smooth out transitions.
	const colorChange = 10;
	currentSkyColor.r += (targetSkyColor.r - currentSkyColor.r) / colorChange * speed;
	currentSkyColor.g += (targetSkyColor.g - currentSkyColor.g) / colorChange * speed;
	currentSkyColor.b += (targetSkyColor.b - currentSkyColor.b) / colorChange * speed;
	
	if (appNodes.skyTint) {
		const tintAlpha = skyLightingSelector() === SKY_LIGHT_DIM ? 0.24 : 0.42;
		appNodes.skyTint.style.backgroundColor = `rgba(${currentSkyColor.r | 0}, ${currentSkyColor.g | 0}, ${currentSkyColor.b | 0}, ${tintAlpha})`;
	}
}

mainStage.addEventListener('ticker', update);


// Helper used to semi-randomly spread particles over an arc
// Values are flexible - `start` and `arcLength` can be negative, and `randomness` is simply a multiplier for random addition.
function createParticleArc(start, arcLength, count, randomness, particleFactory) {
	const angleDelta = arcLength / count;
	// Sometimes there is an extra particle at the end, too close to the start. Subtracting half the angleDelta ensures that is skipped.
	// Would be nice to fix this a better way.
	const end = start + arcLength - (angleDelta * 0.5);
	
	if (end > start) {
		// Optimization: `angle=angle+angleDelta` vs. angle+=angleDelta
		// V8 deoptimises with let compound assignment
		for (let angle=start; angle<end; angle=angle+angleDelta) {
			particleFactory(angle + Math.random() * angleDelta * randomness);
		}
	} else {
		for (let angle=start; angle>end; angle=angle+angleDelta) {
			particleFactory(angle + Math.random() * angleDelta * randomness);
		}
	}
}


/**
 * Helper used to create a spherical burst of particles.
 *
 * @param  {Number} count               The desired number of stars/particles. This value is a suggestion, and the
 *                                      created burst may have more particles. The current algorithm can't perfectly
 *                                      distribute a specific number of points evenly on a sphere's surface.
 * @param  {Function} particleFactory   Called once per star/particle generated. Passed two arguments:
 *                                        `angle`: The direction of the star/particle.
 *                                        `speed`: A multipler for the particle speed, from 0.0 to 1.0.
 * @param  {Number} startAngle=0        For segmented bursts, you can generate only a partial arc of particles. This
 *                                      allows setting the starting arc angle (radians).
 * @param  {Number} arcLength=TAU       The length of the arc (radians). Defaults to a full circle.
 *
 * @return {void}              Returns nothing; it's up to `particleFactory` to use the given data.
 */
function createBurst(count, particleFactory, startAngle=0, arcLength=PI_2) {
	// Assuming sphere with surface area of `count`, calculate various
	// properties of said sphere (unit is stars).
	// Radius
	const R = 0.5 * Math.sqrt(count/Math.PI);
	// Circumference
	const C = 2 * R * Math.PI;
	// Half Circumference
	const C_HALF = C / 2;
	
	// Make a series of rings, sizing them as if they were spaced evenly
	// along the curved surface of a sphere.
	for (let i=0; i<=C_HALF; i++) {
		const ringAngle = i / C_HALF * PI_HALF;
		const ringSize = Math.cos(ringAngle);
		const partsPerFullRing = C * ringSize;
		const partsPerArc = partsPerFullRing * (arcLength / PI_2);
		
		const angleInc = PI_2 / partsPerFullRing;
		const angleOffset = Math.random() * angleInc + startAngle;
		// Each particle needs a bit of randomness to improve appearance.
		const maxRandomAngleOffset = angleInc * 0.33;
		
		for (let i=0; i<partsPerArc; i++) {
			const randomAngleOffset = Math.random() * maxRandomAngleOffset;
			let angle = angleInc * i + angleOffset + randomAngleOffset;
			particleFactory(angle, ringSize);
		}
	}
}




// Various star effects.
// These are designed to be attached to a star's `onDeath` event.

// Crossette breaks star into four same-color pieces which branch in a cross-like shape.
function crossetteEffect(star) {
	const startAngle = Math.random() * PI_HALF;
	createParticleArc(startAngle, PI_2, 4, 0.5, (angle) => {
		Star.add(
			star.x,
			star.y,
			star.color,
			angle,
			Math.random() * 0.6 + 0.75,
			600
		);
	});
}

// Flower is like a mini shell
function floralEffect(star) {
	const count = 12 + 6 * quality;
	createBurst(count, (angle, speedMult) => {
		Star.add(
			star.x,
			star.y,
			star.color,
			angle,
			speedMult * 2.4,
			1000 + Math.random() * 300,
			star.speedX,
			star.speedY
		);
	});
	// Queue burst flash render
	BurstFlash.add(star.x, star.y, 46);
	soundManager.playSound('burstSmall');
}

// Floral burst with willow stars
function fallingLeavesEffect(star) {
	createBurst(7, (angle, speedMult) => {
		const newStar = Star.add(
			star.x,
			star.y,
			INVISIBLE,
			angle,
			speedMult * 2.4,
			2400 + Math.random() * 600,
			star.speedX,
			star.speedY
		);
		
		newStar.sparkColor = COLOR.Gold;
		newStar.sparkFreq = 144 / quality;
		newStar.sparkSpeed = 0.28;
		newStar.sparkLife = 750;
		newStar.sparkLifeVariation = 3.2;
	});
	// Queue burst flash render
	BurstFlash.add(star.x, star.y, 46);
	soundManager.playSound('burstSmall');
}

// Crackle pops into a small cloud of golden sparks.
function crackleEffect(star) {
	const count = isHighQuality ? 32 : 16;
	createParticleArc(0, PI_2, count, 1.8, (angle) => {
		Spark.add(
			star.x,
			star.y,
			COLOR.Gold,
			angle,
			// apply near cubic falloff to speed (places more particles towards outside)
			Math.pow(Math.random(), 0.45) * 2.4,
			300 + Math.random() * 200
		);
	});
}



/**
 * Shell can be constructed with options:
 *
 * spreadSize:      Size of the burst.
 * starCount: Number of stars to create. This is optional, and will be set to a reasonable quantity for size if omitted.
 * starLife:
 * starLifeVariation:
 * color:
 * glitterColor:
 * glitter: One of: 'light', 'medium', 'heavy', 'streamer', 'willow'
 * pistil:
 * pistilColor:
 * streamers:
 * crossette:
 * floral:
 * crackle:
 */
class Shell {
	constructor(options) {
		Object.assign(this, options);
		this.starLifeVariation = options.starLifeVariation || 0.125;
		this.color = options.color || randomColor();
		this.glitterColor = options.glitterColor || this.color;
				
		// Set default starCount if needed, will be based on shell size and scale exponentially, like a sphere's surface area.
		if (!this.starCount) {
			const density = options.starDensity || 1;
			const scaledSize = this.spreadSize / 54;
			this.starCount = Math.max(6, scaledSize * scaledSize * density);
		}
	}
	
	launch(position, launchHeight) {
		const width = stageW;
		const height = stageH;
		// Distance from sides of screen to keep shells.
		const hpad = 60;
		// Distance from top of screen to keep shell bursts.
		const vpad = 50;
		// Minimum burst height, as a percentage of stage height
		const minHeightPercent = 0.45;
		// Minimum burst height in px
		const minHeight = height - height * minHeightPercent;
		
		const launchX = position * (width - hpad * 2) + hpad;
		const launchY = height;
		const burstY = minHeight - (launchHeight * (minHeight - vpad));
		
		const launchDistance = launchY - burstY;
		// Using a custom power curve to approximate Vi needed to reach launchDistance under gravity and air drag.
		// Magic numbers came from testing.
		const launchVelocity = Math.pow(launchDistance * 0.04, 0.64);
		
		const comet = this.comet = Star.add(
			launchX,
			launchY,
			typeof this.color === 'string' && this.color !== 'random' ? this.color : COLOR.White,
			Math.PI,
			launchVelocity * (this.horsetail ? 1.2 : 1),
			// Hang time is derived linearly from Vi; exact number came from testing
			launchVelocity * (this.horsetail ? 100 : 400)
		);
		
		// making comet "heavy" limits air drag
		comet.heavy = true;
		// comet spark trail
		comet.spinRadius = MyMath.random(0.32, 0.85);
		comet.sparkFreq = 32 / quality;
		if (isHighQuality) comet.sparkFreq = 8;
		comet.sparkLife = 320;
		comet.sparkLifeVariation = 3;
		if (this.glitter === 'willow' || this.fallingLeaves) {
			comet.sparkFreq = 20 / quality;
			comet.sparkSpeed = 0.5;
			comet.sparkLife = 500;
		}
		if (this.color === INVISIBLE) {
			comet.sparkColor = COLOR.Gold;
		}
		
		// Randomly make comet "burn out" a bit early.
		// This is disabled for horsetail shells, due to their very short airtime.
		if (Math.random() > 0.4 && !this.horsetail) {
			comet.secondColor = INVISIBLE;
			comet.transitionTime = Math.pow(Math.random(), 1.5) * 700 + 500;
		}
		
		comet.onDeath = comet => this.burst(comet.x, comet.y);
		
		soundManager.playSound('lift');
	}
	
	burst(x, y) {
		// Set burst speed so overall burst grows to set size. This specific formula was derived from testing, and is affected by simulated air drag.
		const speed = this.spreadSize / 96;

		let color, onDeath, sparkFreq, sparkSpeed, sparkLife;
		let sparkLifeVariation = 0.25;
		// Some death effects, like crackle, play a sound, but should only be played once.
		let playedDeathSound = false;
		
		if (this.crossette) onDeath = (star) => {
			if (!playedDeathSound) {
				soundManager.playSound('crackleSmall');
				playedDeathSound = true;
			}
			crossetteEffect(star);
		}
		if (this.crackle) onDeath = (star) => {
			if (!playedDeathSound) {
				soundManager.playSound('crackle');
				playedDeathSound = true;
			}
			crackleEffect(star);
		}
		if (this.floral) onDeath = floralEffect;
		if (this.fallingLeaves) onDeath = fallingLeavesEffect;
		
		if (this.glitter === 'light') {
			sparkFreq = 400;
			sparkSpeed = 0.3;
			sparkLife = 300;
			sparkLifeVariation = 2;
		}
		else if (this.glitter === 'medium') {
			sparkFreq = 200;
			sparkSpeed = 0.44;
			sparkLife = 700;
			sparkLifeVariation = 2;
		}
		else if (this.glitter === 'heavy') {
			sparkFreq = 80;
			sparkSpeed = 0.8;
			sparkLife = 1400;
			sparkLifeVariation = 2;
		}
		else if (this.glitter === 'thick') {
			sparkFreq = 16;
			sparkSpeed = isHighQuality ? 1.65 : 1.5;
			sparkLife = 1400;
			sparkLifeVariation = 3;
		}
		else if (this.glitter === 'streamer') {
			sparkFreq = 32;
			sparkSpeed = 1.05;
			sparkLife = 620;
			sparkLifeVariation = 2;
		}
		else if (this.glitter === 'willow') {
			sparkFreq = 120;
			sparkSpeed = 0.34;
			sparkLife = 1400;
			sparkLifeVariation = 3.8;
		}
		
		// Apply quality to spark count
		sparkFreq = sparkFreq / quality;
		
		// Star factory for primary burst, pistils, and streamers.
		let firstStar = true;
		const starFactory = (angle, speedMult) => {
			// For non-horsetail shells, compute an initial vertical speed to add to star burst.
			// The magic number comes from testing what looks best. The ideal is that all shell
			// bursts appear visually centered for the majority of the star life (excl. willows etc.)
			const standardInitialSpeed = this.spreadSize / 1800;
			
			const star = Star.add(
				x,
				y,
				color || randomColor(),
				angle,
				speedMult * speed,
				// add minor variation to star life
				this.starLife + Math.random() * this.starLife * this.starLifeVariation,
				this.horsetail ? this.comet && this.comet.speedX : 0,
				this.horsetail ? this.comet && this.comet.speedY : -standardInitialSpeed
			);
	
			if (this.secondColor) {
				star.transitionTime = this.starLife * (Math.random() * 0.05 + 0.32);
				star.secondColor = this.secondColor;
			}

			if (this.strobe) {
				star.transitionTime = this.starLife * (Math.random() * 0.08 + 0.46);
				star.strobe = true;
				// How many milliseconds between switch of strobe state "tick". Note that the strobe pattern
				// is on:off:off, so this is the "on" duration, while the "off" duration is twice as long.
				star.strobeFreq = Math.random() * 20 + 40;
				if (this.strobeColor) {
					star.secondColor = this.strobeColor;
				}
			}
			
			star.onDeath = onDeath;

			if (this.glitter) {
				star.sparkFreq = sparkFreq;
				star.sparkSpeed = sparkSpeed;
				star.sparkLife = sparkLife;
				star.sparkLifeVariation = sparkLifeVariation;
				star.sparkColor = this.glitterColor;
				star.sparkTimer = Math.random() * star.sparkFreq;
			}
		};
		
		
		if (typeof this.color === 'string') {
			if (this.color === 'random') {
				color = null; // falsey value creates random color in starFactory
			} else {
				color = this.color;
			}
			
			// Heart-shaped parametric burst
			if (this.heart) {
				const heartScale = speed / 15.5;
				createParticleArc(0, PI_2, this.starCount, 0.04, t => {
					const hx = 16 * Math.pow(Math.sin(t), 3);
					const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
					const newSpeed = MyMath.pointDist(0, 0, hx, hy) * heartScale;
					const newAngle = Math.atan2(hx, hy);
					const star = Star.add(
						x,
						y,
						color,
						newAngle,
						newSpeed,
						this.starLife + Math.random() * this.starLife * this.starLifeVariation
					);
					if (this.glitter) {
						star.sparkFreq = sparkFreq;
						star.sparkSpeed = sparkSpeed;
						star.sparkLife = sparkLife;
						star.sparkLifeVariation = sparkLifeVariation;
						star.sparkColor = this.glitterColor;
						star.sparkTimer = Math.random() * star.sparkFreq;
					}
				});
			}
			// Rings have positional randomness, but are rotated randomly
			else if (this.ring) {
				const ringStartAngle = Math.random() * Math.PI;
				const ringSquash = Math.pow(Math.random(), 2) * 0.85 + 0.15;;
				
				createParticleArc(0, PI_2, this.starCount, 0, angle => {
					// Create a ring, squashed horizontally
					const initSpeedX = Math.sin(angle) * speed * ringSquash;
					const initSpeedY = Math.cos(angle) * speed;
					// Rotate ring
					const newSpeed = MyMath.pointDist(0, 0, initSpeedX, initSpeedY);
					const newAngle = MyMath.pointAngle(0, 0, initSpeedX, initSpeedY) + ringStartAngle;
					const star = Star.add(
						x,
						y,
						color,
						newAngle,
						// apply near cubic falloff to speed (places more particles towards outside)
						newSpeed,//speed,
						// add minor variation to star life
						this.starLife + Math.random() * this.starLife * this.starLifeVariation
					);
					
					if (this.glitter) {
						star.sparkFreq = sparkFreq;
						star.sparkSpeed = sparkSpeed;
						star.sparkLife = sparkLife;
						star.sparkLifeVariation = sparkLifeVariation;
						star.sparkColor = this.glitterColor;
						star.sparkTimer = Math.random() * star.sparkFreq;
					}
				});
			}
			// Normal burst
			else {
				createBurst(this.starCount, starFactory);
			}
		}
		else if (Array.isArray(this.color)) {
			if (Math.random() < 0.5) {
				const start = Math.random() * Math.PI;
				const start2 = start + Math.PI;
				const arc = Math.PI;
				color = this.color[0];
				// Not creating a full arc automatically reduces star count.
				createBurst(this.starCount, starFactory, start, arc);
				color = this.color[1];
				createBurst(this.starCount, starFactory, start2, arc);
			} else {
				color = this.color[0];
				createBurst(this.starCount / 2, starFactory);
				color = this.color[1];
				createBurst(this.starCount / 2, starFactory);
			}
		}
		else {
			throw new Error('Invalid shell color. Expected string or array of strings, but got: ' + this.color);
		}
		
		if (this.pistil) {
			const innerShell = new Shell({
				spreadSize: this.spreadSize * 0.5,
				starLife: this.starLife * 0.6,
				starLifeVariation: this.starLifeVariation,
				starDensity: 1.4,
				color: this.pistilColor,
				glitter: 'light',
				glitterColor: this.pistilColor === COLOR.Gold ? COLOR.Gold : COLOR.White
			});
			innerShell.burst(x, y);
		}
		
		if (this.streamers) {
			const innerShell = new Shell({
				spreadSize: this.spreadSize * 0.9,
				starLife: this.starLife * 0.8,
				starLifeVariation: this.starLifeVariation,
				starCount: Math.floor(Math.max(6, this.spreadSize / 45)),
				color: COLOR.White,
				glitter: 'streamer'
			});
			innerShell.burst(x, y);
		}
		
		// Queue burst flash render & subtle realistic smoke puff
		BurstFlash.add(x, y, this.spreadSize / 4);
		if (this.comet) {
			const smokeCol = typeof this.color === 'string'
				? this.color
				: (Array.isArray(this.color) ? this.color[0] : COLOR.Gold);
			skyBackdrop.spawnSmoke(x, y, this.spreadSize / 3.2, smokeCol);
		}

		// Play sound, but only for "original" shell, the one that was launched.
		// We don't want multiple sounds from pistil or streamer "sub-shells".
		// This can be detected by the presence of a comet.
		if (this.comet) {
			// Scale explosion sound based on current shell size and selected (max) shell size.
			// Shooting selected shell size will always sound the same no matter the selected size,
			// but when smaller shells are auto-fired, they will sound smaller. It doesn't sound great
			// when a value too small is given though, so instead of basing it on proportions, we just
			// look at the difference in size and map it to a range known to sound good.
			const maxDiff = 2;
			const sizeDifferenceFromMaxSize = Math.min(maxDiff, shellSizeSelector() - this.shellSize);
			const soundScale = (1 - sizeDifferenceFromMaxSize / maxDiff) * 0.3 + 0.7;
			soundManager.playSound('burst', soundScale);
		}
	}
}



const BurstFlash = {
	active: [],
	_pool: [],
	
	_new() {
		return {}
	},
	
	add(x, y, radius) {
		const instance = this._pool.pop() || this._new();
		
		instance.x = x;
		instance.y = y;
		instance.radius = radius;
		
		this.active.push(instance);
		return instance;
	},
	
	returnInstance(instance) {
		this._pool.push(instance);
	}
};



// Helper to generate objects for storing active particles.
// Particles are stored in arrays keyed by color (code, not name) for improved rendering performance.
function createParticleCollection() {
	const collection = {};
	COLOR_CODES_W_INVIS.forEach(color => {
		collection[color] = [];
	});
	return collection;
}


// Star properties (WIP)
// -----------------------
// transitionTime - how close to end of life that star transition happens

const Star = {
	// Visual properties
	drawWidth: 3,
	airDrag: 0.98,
	airDragHeavy: 0.992,
	
	// Star particles will be keyed by color
	active: createParticleCollection(),
	_pool: [],
	
	_new() {
		return {};
	},

	add(x, y, color, angle, speed, life, speedOffX, speedOffY) {
		const instance = this._pool.pop() || this._new();
		
		instance.visible = true;
		instance.heavy = false;
		instance.x = x;
		instance.y = y;
		instance.prevX = x;
		instance.prevY = y;
		instance.color = color;
		instance.speedX = Math.sin(angle) * speed + (speedOffX || 0);
		instance.speedY = Math.cos(angle) * speed + (speedOffY || 0);
		instance.life = life;
		instance.fullLife = life;
		instance.spinAngle = Math.random() * PI_2;
		instance.spinSpeed = 0.8;
		instance.spinRadius = 0;
		instance.sparkFreq = 0; // ms between spark emissions
		instance.sparkSpeed = 1;
		instance.sparkTimer = 0;
		instance.sparkColor = color;
		instance.sparkLife = 750;
		instance.sparkLifeVariation = 0.25;
		instance.strobe = false;
		
		this.active[color].push(instance);
		return instance;
	},

	// Public method for cleaning up and returning an instance back to the pool.
	returnInstance(instance) {
		// Call onDeath handler if available (and pass it current star instance)
		instance.onDeath && instance.onDeath(instance);
		// Clean up
		instance.onDeath = null;
		instance.secondColor = null;
		instance.transitionTime = 0;
		instance.colorChanged = false;
		// Add back to the pool.
		this._pool.push(instance);
	}
};


const Spark = {
	// Visual properties
	drawWidth: 0, // set in `configDidUpdate()`
	airDrag: 0.9,
	
	// Star particles will be keyed by color
	active: createParticleCollection(),
	_pool: [],
	
	_new() {
		return {};
	},

	add(x, y, color, angle, speed, life) {
		const instance = this._pool.pop() || this._new();
		
		instance.x = x;
		instance.y = y;
		instance.prevX = x;
		instance.prevY = y;
		instance.color = color;
		instance.speedX = Math.sin(angle) * speed;
		instance.speedY = Math.cos(angle) * speed;
		instance.life = life;
		
		this.active[color].push(instance);
		return instance;
	},

	// Public method for cleaning up and returning an instance back to the pool.
	returnInstance(instance) {
		// Add back to the pool.
		this._pool.push(instance);
	}
};



const soundManager = {
	baseURL: 'https://s3-us-west-2.amazonaws.com/s.cdpn.io/329180/',
	ctx: (() => {
		try {
			const AudioCtx = window.AudioContext || window.webkitAudioContext;
			return AudioCtx ? new AudioCtx() : null;
		} catch (e) {
			return null;
		}
	})(),
	sources: {
		lift: {
			volume: 1,
			playbackRateMin: 0.85,
			playbackRateMax: 0.95,
			fileNames: [
				'lift1.mp3',
				'lift2.mp3',
				'lift3.mp3'
			]
		},
		burst: {
			volume: 1,
			playbackRateMin: 0.8,
			playbackRateMax: 0.9,
			fileNames: [
				'burst1.mp3',
				'burst2.mp3'
			]
		},
		burstSmall: {
			volume: 0.25,
			playbackRateMin: 0.8,
			playbackRateMax: 1,
			fileNames: [
				'burst-sm-1.mp3',
				'burst-sm-2.mp3'
			]
		},
		crackle: {
			volume: 0.2,
			playbackRateMin: 1,
			playbackRateMax: 1,
			fileNames: ['crackle1.mp3']
		},
		crackleSmall: {
			volume: 0.3,
			playbackRateMin: 1,
			playbackRateMax: 1,
			fileNames: ['crackle-sm-1.mp3']
		}
	},

	preload() {
		if (!this.ctx) {
			return Promise.resolve();
		}
		const allFilePromises = [];

		function checkStatus(response) {
			if (response.status >= 200 && response.status < 300) {
				return response;
			}
			const customError = new Error(response.statusText);
			customError.response = response;
			throw customError;
		}

		const types = Object.keys(this.sources);
		types.forEach(type => {
			const source = this.sources[type];
			const { fileNames } = source;
			const filePromises = [];
			fileNames.forEach(fileName => {
				const fileURL = this.baseURL + fileName;
				// Promise will resolve with decoded audio buffer.
				const promise = fetch(fileURL)
					.then(checkStatus)
					.then(response => response.arrayBuffer())
					.then(data => new Promise((resolve, reject) => {
						this.ctx.decodeAudioData(data, resolve, reject);
					}));

				filePromises.push(promise);
				allFilePromises.push(promise);
			});

			Promise.allSettled(filePromises)
				.then(results => {
					source.buffers = results
						.filter(r => r.status === 'fulfilled')
						.map(r => r.value);
				});
		});

		return Promise.allSettled(allFilePromises);
	},
	
	pauseAll() {
		if (this.ctx && this.ctx.state === 'running') {
			this.ctx.suspend().catch(() => {});
		}
	},

	resumeAll() {
		if (!this.ctx) return;
		if (this.ctx.state !== 'running') {
			this.ctx.resume().catch(() => {});
		}
		// Play a sound with no volume for iOS. This 'unlocks' the audio context when the user first enables sound.
		this.playSound('lift', 0);
		setTimeout(() => {
			if (this.ctx && this.ctx.state !== 'running') {
				this.ctx.resume().catch(() => {});
			}
		}, 200);
	},
	
	// Private property used to throttle small burst sounds.
	_lastSmallBurstTime: 0,

	playFallbackPop(scale=1) {
		if (!this.ctx) return;
		const now = this.ctx.currentTime;
		const dur = 0.22 + scale * 0.14;
		const osc = this.ctx.createOscillator();
		const gain = this.ctx.createGain();
		osc.type = 'triangle';
		osc.frequency.setValueAtTime(110 + scale * 30, now);
		osc.frequency.exponentialRampToValueAtTime(34, now + dur);
		gain.gain.setValueAtTime(0.14 * scale, now);
		gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
		osc.connect(gain);
		gain.connect(this.ctx.destination);
		osc.start(now);
		osc.stop(now + dur);
	},

	playChime(kind='intro') {
		if (!this.ctx || !soundEnabledSelector()) return;
		try {
			if (this.ctx.state !== 'running') {
				this.ctx.resume().catch(() => {});
			}
			const notes = kind === 'lantern'
				? [523.25, 659.25, 783.99]
				: kind === 'midnight'
					? [523.25, 659.25, 783.99, 1046.5, 1318.5]
					: [523.25, 659.25, 783.99, 1046.5];
			const base = this.ctx.currentTime + 0.03;
			notes.forEach((freq, i) => {
				const start = base + i * 0.095;
				const osc = this.ctx.createOscillator();
				const gain = this.ctx.createGain();
				osc.type = 'sine';
				osc.frequency.setValueAtTime(freq, start);
				gain.gain.setValueAtTime(0.0001, start);
				gain.gain.linearRampToValueAtTime(0.085, start + 0.025);
				gain.gain.exponentialRampToValueAtTime(0.0008, start + 1.15);
				osc.connect(gain);
				gain.connect(this.ctx.destination);
				osc.start(start);
				osc.stop(start + 1.2);
			});
		} catch (e) {}
	},

	playLanternWhoosh() {
		if (!this.ctx || !soundEnabledSelector()) return;
		try {
			if (this.ctx.state !== 'running') {
				this.ctx.resume().catch(() => {});
			}
			const sampleRate = this.ctx.sampleRate;
			const dur = 0.65;
			const buf = this.ctx.createBuffer(1, Math.floor(sampleRate * dur), sampleRate);
			const data = buf.getChannelData(0);
			for (let i = 0; i < data.length; i++) {
				data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI);
			}
			const src = this.ctx.createBufferSource();
			src.buffer = buf;
			const filter = this.ctx.createBiquadFilter();
			filter.type = 'bandpass';
			filter.frequency.setValueAtTime(220, this.ctx.currentTime);
			filter.frequency.exponentialRampToValueAtTime(640, this.ctx.currentTime + dur);
			filter.Q.value = 1.6;
			const gain = this.ctx.createGain();
			gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
			gain.gain.linearRampToValueAtTime(0.09, this.ctx.currentTime + 0.16);
			gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
			src.connect(filter);
			filter.connect(gain);
			gain.connect(this.ctx.destination);
			src.start();
		} catch (e) {}
	},

	playSound(type, scale=1) {
		scale = MyMath.clamp(scale, 0, 1);

		if (!this.ctx || !canPlaySoundSelector() || simSpeed < 0.95) {
			return;
		}
		
		if (type === 'burstSmall') {
			const now = Date.now();
			if (now - this._lastSmallBurstTime < 20) {
				return;
			}
			this._lastSmallBurstTime = now;
		}
		
		const source = this.sources[type];

		if (!source || !source.buffers || !source.buffers.length) {
			if (type === 'burst' && scale > 0.1) {
				this.playFallbackPop(scale);
			}
			return;
		}
		
		const initialVolume = source.volume;
		const initialPlaybackRate = MyMath.random(
			source.playbackRateMin,
			source.playbackRateMax
		);
		
		const scaledVolume = initialVolume * scale;
		const scaledPlaybackRate = initialPlaybackRate * (2 - scale);
		
		const gainNode = this.ctx.createGain();
		gainNode.gain.value = scaledVolume;

		const buffer = MyMath.randomChoice(source.buffers);
		const bufferSource = this.ctx.createBufferSource();
		bufferSource.playbackRate.value = scaledPlaybackRate;
		bufferSource.buffer = buffer;
		bufferSource.connect(gainNode);
		gainNode.connect(this.ctx.destination);
		bufferSource.start(0);
	}
};




// One-tap Grand Finale celebration barrage
let grandFinaleActive = false;
function triggerGrandFinale(isMidnight) {
	if (store.state.paused) {
		togglePause(false);
	}
	if (store.state.menuOpen || store.state.shareOpen || store.state.lanternOpen) {
		store.setState({ menuOpen: false, shareOpen: false, lanternOpen: false });
	}
	if (grandFinaleActive) return;
	grandFinaleActive = true;
	hideTapHint();
	haptic([18, 30, 24]);
	if (isMidnight) {
		const celebrationYear = new Date().getFullYear();
		applyDynamicYear(celebrationYear);
		soundManager.playChime('midnight');
		skyBackdrop.spawnLantern(`Welcome ${celebrationYear} ✨`);
	}
	
	const size = Math.min(4, Math.max(shellSizeSelector(), isMidnight ? 3 : 2));
	const theme = COLOR_THEMES[themeSelector()] || COLOR_THEMES['royal-gold'];
	const accentColors = theme.colors;
	
	// Dramatic opening pyramid
	seqPyramid();
	
	// Rapid celebratory bursts matching the active theme
	const totalBursts = isMidnight ? 22 : 14;
	for (let i = 0; i < totalBursts; i++) {
		setTimeout(() => {
			if (!isRunning()) return;
			const isSpecial = i % 5 === 0;
			const shellConfig = isSpecial
				? heartShell(Math.max(2, size - 0.5))
				: crysanthemumShell(Math.max(1.5, size - Math.random() * 1.2));
			if (!isSpecial && Math.random() < 0.78) {
				shellConfig.color = MyMath.randomChoice(accentColors);
				shellConfig.glitter = 'light';
				shellConfig.glitterColor = COLOR.Champagne;
			}
			const shell = new Shell(shellConfig);
			shell.launch(fitShellPositionInBoundsH(Math.random()), 0.35 + Math.random() * 0.48);
		}, 450 + i * 240);
	}
	
	setTimeout(() => {
		grandFinaleActive = false;
	}, 450 + totalBursts * 240 + 800);
}

// Single source of truth for dynamic New Year year & mode:
// 1 Jan – 31 Jan → Celebration Mode ("Welcome <year>!", countdown hidden)
// 1 Feb – 31 Dec → Countdown Mode (counts down to 1 Jan <year + 1>)
function getNewYearContext(now = new Date()) {
	const year = now.getFullYear();
	const isCelebrationMonth = now.getMonth() === 0; // January
	const displayYear = isCelebrationMonth ? year : year + 1;
	const targetTime = new Date(year + 1, 0, 1, 0, 0, 0).getTime();
	return { displayYear, targetTime, isCelebrationMonth };
}

function applyDynamicYear(year) {
	document.querySelectorAll('[data-year]').forEach(el => {
		el.textContent = String(year);
	});
}

// Personalized ?to=Name greeting
let currentRecipientName = '';
function sanitizeRecipientName(raw) {
	if (!raw) return '';
	return String(raw).trim().replace(/\s+/g, ' ').slice(0, 32);
}

function applyRecipientGreeting() {
	const params = new URLSearchParams(window.location.search);
	const name = sanitizeRecipientName(params.get('to'));
	currentRecipientName = name;
	if (name && appNodes.greetingTitleText) {
		appNodes.greetingTitleText.textContent = `Happy New Year, ${name}`;
		document.title = `✨ Happy New Year, ${name}! ✨`;
	}
	if (name && appNodes.welcomeIntroTitle) {
		appNodes.welcomeIntroTitle.textContent = `A Special Wish For ${name}`;
	}
}

// 1-Tap Luxury Welcome Intro (auto-unlocks audio cleanly)
function initWelcomeIntro() {
	if (!appNodes.welcomeIntro) {
		initTapHint();
		return;
	}
	const dismissIntro = (enableSound) => {
		appNodes.welcomeIntro.classList.add('closing');
		if (enableSound) {
			toggleSound(true);
			setTimeout(() => soundManager.playChime('intro'), 120);
			haptic([14, 24, 18]);
		}
		setTimeout(() => {
			if (appNodes.welcomeIntro && appNodes.welcomeIntro.parentNode) {
				appNodes.welcomeIntro.remove();
			}
			initTapHint();
		}, 680);
		// Celebratory opening burst right as curtain lifts
		setTimeout(() => {
			if (isRunning()) {
				seqPyramid();
			}
		}, 280);
	};
	
	if (appNodes.welcomeOpenBtn) {
		appNodes.welcomeOpenBtn.addEventListener('click', () => dismissIntro(true));
	}
	if (appNodes.welcomeSkipBtn) {
		appNodes.welcomeSkipBtn.addEventListener('click', () => dismissIntro(false));
	}
}

// Floating Wish Lantern modal logic
function initLanternModal() {
	if (!appNodes.lanternReleaseBtn || !appNodes.lanternWishInput) return;
	const release = () => {
		const { displayYear } = getNewYearContext();
		const wish = sanitizeRecipientName(appNodes.lanternWishInput.value) || `May ${displayYear} shine bright`;
		appNodes.lanternWishInput.value = '';
		toggleLantern(false);
		hideTapHint();
		skyBackdrop.spawnLantern(wish);
		soundManager.playLanternWhoosh();
		soundManager.playChime('lantern');
		haptic(18);
	};
	appNodes.lanternReleaseBtn.addEventListener('click', release);
	appNodes.lanternWishInput.addEventListener('keydown', (e) => {
		if (e.key === 'Enter') {
			e.preventDefault();
			release();
		}
	});
}

// Generate & download a crisp 9:16 WhatsApp Status / IG Story PNG card
async function downloadStatusCard(rawName) {
	const name = sanitizeRecipientName(rawName || currentRecipientName);
	if (document.fonts && document.fonts.ready) {
		try {
			await document.fonts.ready;
		} catch (e) {}
	}
	const W = 1080;
	const H = 1920;
	const canvas = document.createElement('canvas');
	canvas.width = W;
	canvas.height = H;
	const ctx = canvas.getContext('2d');
	
	// Deep midnight sky gradient
	const bg = ctx.createLinearGradient(0, 0, 0, H);
	bg.addColorStop(0, '#02040b');
	bg.addColorStop(0.5, '#070e28');
	bg.addColorStop(0.84, '#13193b');
	bg.addColorStop(1, '#040710');
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, W, H);
	
	// Horizon warm mist glow
	const horizon = ctx.createRadialGradient(W / 2, H * 0.88, 20, W / 2, H * 0.88, W * 0.72);
	horizon.addColorStop(0, 'rgba(255, 195, 90, 0.16)');
	horizon.addColorStop(1, 'rgba(255, 195, 90, 0)');
	ctx.fillStyle = horizon;
	ctx.fillRect(0, H * 0.55, W, H * 0.45);
	
	// Twinkling stars
	for (let i = 0; i < 120; i++) {
		const sx = Math.random() * W;
		const sy = Math.random() * H * 0.82;
		const sr = Math.random() < 0.1 ? 3 : 1 + Math.random() * 1.8;
		ctx.globalAlpha = 0.25 + Math.random() * 0.7;
		ctx.fillStyle = Math.random() < 0.5 ? '#fff8df' : '#dcebff';
		ctx.beginPath();
		ctx.arc(sx, sy, sr, 0, PI_2);
		ctx.fill();
	}
	ctx.globalAlpha = 1;
	
	// Crescent moon top-left (uses real telescope PNG on http/https)
	ctx.save();
	ctx.translate(150, 190);
	ctx.shadowColor = 'rgba(255, 224, 130, 0.55)';
	ctx.shadowBlur = 40;
	if (window.location.protocol !== 'file:' && moonSprite.complete && moonSprite.naturalWidth > 0) {
		ctx.rotate(-0.18);
		ctx.drawImage(moonSprite, -66, -66, 132, 132);
	} else {
		ctx.fillStyle = '#f8e2a0';
		ctx.beginPath();
		ctx.arc(0, 0, 48, 0, PI_2);
		ctx.fill();
		ctx.shadowBlur = 0;
		ctx.fillStyle = '#040819';
		ctx.beginPath();
		ctx.arc(20, -14, 42, 0, PI_2);
		ctx.fill();
	}
	ctx.restore();
	
	// Subtle floating real lanterns on the status card (http/https)
	if (window.location.protocol !== 'file:' && lanternSprite.complete && lanternSprite.naturalWidth > 0) {
		ctx.save();
		ctx.globalAlpha = 0.88;
		ctx.drawImage(lanternSprite, 860, 1380, 68, 96);
		ctx.globalAlpha = 0.55;
		ctx.drawImage(lanternSprite, 160, 1460, 42, 60);
		ctx.restore();
	}
	
	// Decorative themed fireworks bursts
	const theme = COLOR_THEMES[themeSelector()] || COLOR_THEMES['royal-gold'];
	function drawBurst(cx, cy, radius, color, rays) {
		const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius * 1.15);
		glow.addColorStop(0, 'rgba(255, 240, 190, 0.26)');
		glow.addColorStop(1, 'rgba(255, 210, 120, 0)');
		ctx.fillStyle = glow;
		ctx.beginPath();
		ctx.arc(cx, cy, radius * 1.15, 0, PI_2);
		ctx.fill();
		for (let i = 0; i < rays; i++) {
			const ang = (i / rays) * PI_2 + Math.random() * 0.08;
			const len = radius * (0.58 + Math.random() * 0.45);
			const x2 = cx + Math.cos(ang) * len;
			const y2 = cy + Math.sin(ang) * len + 18;
			const lg = ctx.createLinearGradient(cx, cy, x2, y2);
			lg.addColorStop(0, 'rgba(255,255,255,0)');
			lg.addColorStop(0.55, color);
			lg.addColorStop(1, '#fff8dc');
			ctx.strokeStyle = lg;
			ctx.lineWidth = 3.2;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(cx + Math.cos(ang) * 18, cy + Math.sin(ang) * 18);
			ctx.lineTo(x2, y2);
			ctx.stroke();
		}
	}
	drawBurst(230, 420, 260, theme.colors[0], 42);
	drawBurst(850, 360, 290, theme.colors[1 % theme.colors.length], 46);
	drawBurst(180, 1340, 210, theme.colors[2 % theme.colors.length], 34);
	drawBurst(880, 1290, 240, theme.colors[0], 38);
	
	// Centered luxury typography
	const { displayYear } = getNewYearContext();
	const spacedYear = String(displayYear).split('').join(' ');
	ctx.textAlign = 'center';
	ctx.fillStyle = '#ffe89a';
	ctx.font = '600 38px Cinzel, Georgia, serif';
	ctx.fillText(`—  ${spacedYear}  —`, W / 2, 740);
	
	const titleGrad = ctx.createLinearGradient(0, 790, 0, 960);
	titleGrad.addColorStop(0, '#fff9d6');
	titleGrad.addColorStop(0.5, '#ffd700');
	titleGrad.addColorStop(1, '#e09c00');
	ctx.fillStyle = titleGrad;
	ctx.shadowColor = 'rgba(255, 200, 60, 0.45)';
	ctx.shadowBlur = 32;
	ctx.font = '400 132px "Great Vibes", Georgia, serif';
	ctx.fillText('Happy New Year', W / 2, 910, W - 100);
	if (name) {
		ctx.font = '400 112px "Great Vibes", Georgia, serif';
		ctx.fillText(name, W / 2, 1035, W - 120);
	}
	ctx.shadowBlur = 0;
	
	const msgY = name ? 1135 : 1040;
	ctx.fillStyle = 'rgba(255, 248, 225, 0.92)';
	ctx.font = '300 36px Poppins, Arial, sans-serif';
	ctx.fillText('May this year shine brighter than ever!', W / 2, msgY);
	
	const divY = msgY + 75;
	const divGrad = ctx.createLinearGradient(W / 2 - 180, divY, W / 2 + 180, divY);
	divGrad.addColorStop(0, 'rgba(255,215,0,0)');
	divGrad.addColorStop(0.5, 'rgba(255,215,0,0.85)');
	divGrad.addColorStop(1, 'rgba(255,215,0,0)');
	ctx.strokeStyle = divGrad;
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.moveTo(W / 2 - 180, divY);
	ctx.lineTo(W / 2 + 180, divY);
	ctx.stroke();
	
	ctx.fillStyle = 'rgba(207, 239, 255, 0.9)';
	ctx.font = '400 30px Poppins, Arial, sans-serif';
	ctx.fillText('—  RAKESH KUSHWAHA  —', W / 2, divY + 74);
	
	// Minimal skyline + water at bottom
	ctx.fillStyle = '#040712';
	const skylineY = H - 150;
	ctx.fillRect(0, skylineY + 60, W, 90);
	for (let x = 0; x < W; x += 64) {
		const bh = 40 + ((x * 37) % 120);
		ctx.fillRect(x, skylineY + 60 - bh, 56, bh);
		if (bh > 80) {
			ctx.fillStyle = 'rgba(255, 218, 130, 0.55)';
			ctx.fillRect(x + 14, skylineY + 60 - bh + 22, 6, 8);
			ctx.fillRect(x + 34, skylineY + 60 - bh + 44, 6, 8);
			ctx.fillStyle = '#040712';
		}
	}
	const waterGrad = ctx.createLinearGradient(0, H - 90, 0, H);
	waterGrad.addColorStop(0, '#0a1228');
	waterGrad.addColorStop(1, '#02040a');
	ctx.fillStyle = waterGrad;
	ctx.fillRect(0, H - 90, W, 90);
	
	const slug = name ? `-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}` : '';
	const link = document.createElement('a');
	link.download = `happy-new-year-${displayYear}${slug}.png`;
	link.href = canvas.toDataURL('image/png');
	document.body.appendChild(link);
	link.click();
	document.body.removeChild(link);
}

// Share modal logic
let copyResetTimer = null;
let downloadResetTimer = null;
function buildShareUrl(rawName) {
	const name = sanitizeRecipientName(rawName);
	const base = window.location.href.split('?')[0].split('#')[0];
	if (!name) return base;
	return `${base}?to=${encodeURIComponent(name)}`;
}

function updateSharePreview() {
	if (!appNodes.shareNameInput) return;
	const name = sanitizeRecipientName(appNodes.shareNameInput.value);
	const url = buildShareUrl(name);
	if (appNodes.sharePreviewText) {
		appNodes.sharePreviewText.textContent = name ? `Happy New Year, ${name}` : 'Happy New Year';
	}
	if (appNodes.shareUrlPreview) {
		appNodes.shareUrlPreview.textContent = url;
	}
}

function copyTextFallback(text) {
	const ta = document.createElement('textarea');
	ta.value = text;
	ta.setAttribute('readonly', '');
	ta.style.position = 'fixed';
	ta.style.opacity = '0';
	document.body.appendChild(ta);
	ta.select();
	try {
		document.execCommand('copy');
	} catch (e) {}
	document.body.removeChild(ta);
}

function initShareModal() {
	if (!appNodes.shareNameInput) return;
	appNodes.shareNameInput.addEventListener('input', updateSharePreview);
	
	appNodes.shareCopyBtn.addEventListener('click', () => {
		const url = buildShareUrl(appNodes.shareNameInput.value);
		const onCopied = () => {
			appNodes.shareCopyBtn.classList.add('copied');
			const useEl = appNodes.shareCopyBtn.querySelector('use');
			const labelEl = appNodes.shareCopyBtn.querySelector('span');
			if (useEl) {
				useEl.setAttribute('href', '#icon-check');
				useEl.setAttribute('xlink:href', '#icon-check');
			}
			if (labelEl) labelEl.textContent = 'Copied!';
			clearTimeout(copyResetTimer);
			copyResetTimer = setTimeout(() => {
				appNodes.shareCopyBtn.classList.remove('copied');
				if (useEl) {
					useEl.setAttribute('href', '#icon-copy');
					useEl.setAttribute('xlink:href', '#icon-copy');
				}
				if (labelEl) labelEl.textContent = 'Copy Link';
			}, 2000);
		};
		
		if (navigator.clipboard && navigator.clipboard.writeText) {
			navigator.clipboard.writeText(url).then(onCopied, () => {
				copyTextFallback(url);
				onCopied();
			});
		} else {
			copyTextFallback(url);
			onCopied();
		}
	});
	
	appNodes.shareWhatsappBtn.addEventListener('click', () => {
		const name = sanitizeRecipientName(appNodes.shareNameInput.value);
		const url = buildShareUrl(name);
		const { displayYear } = getNewYearContext();
		const wish = name
			? `✨ Happy New Year ${displayYear}, ${name}! ✨\nMay this year shine brighter than ever! Tap below for a little surprise 🎆\n${url}`
			: `✨ Happy New Year ${displayYear}! ✨\nMay this year shine brighter than ever! Tap below for a little surprise 🎆\n${url}`;
		window.open(`https://wa.me/?text=${encodeURIComponent(wish)}`, '_blank', 'noopener,noreferrer');
	});
	
	if (appNodes.shareDownloadBtn) {
		appNodes.shareDownloadBtn.addEventListener('click', async () => {
			const labelEl = appNodes.shareDownloadBtn.querySelector('span');
			const useEl = appNodes.shareDownloadBtn.querySelector('use');
			await downloadStatusCard(appNodes.shareNameInput.value);
			appNodes.shareDownloadBtn.classList.add('copied');
			if (useEl) {
				useEl.setAttribute('href', '#icon-check');
				useEl.setAttribute('xlink:href', '#icon-check');
			}
			if (labelEl) labelEl.textContent = 'Card Saved!';
			clearTimeout(downloadResetTimer);
			downloadResetTimer = setTimeout(() => {
				appNodes.shareDownloadBtn.classList.remove('copied');
				if (useEl) {
					useEl.setAttribute('href', '#icon-download');
					useEl.setAttribute('xlink:href', '#icon-download');
				}
				if (labelEl) labelEl.textContent = 'Download Status Card (9:16)';
			}, 2200);
		});
	}
	
	updateSharePreview();
}

// Live countdown to next Jan 1, 00:00:00 local time
// Full January (1–31 Jan) stays in Celebration Mode ("Welcome <year>!")
function initCountdown() {
	if (!appNodes.countdownGrid || !appNodes.countdownDone) return;
	const { displayYear, targetTime, isCelebrationMonth } = getNewYearContext();
	const dayMs = 86400000;
	const seasonStart = new Date(displayYear - 1, 1, 1, 0, 0, 0).getTime(); // Feb 1
	let wasCountingDown = false;
	let timerId = null;
	let lastSecStr = '';
	
	function pad(n) {
		return n < 10 ? '0' + n : String(n);
	}
	
	function enterCelebration(year, crossedMidnight) {
		applyDynamicYear(year);
		appNodes.countdownGrid.classList.add('remove');
		if (appNodes.countdownProgress) appNodes.countdownProgress.classList.add('remove');
		if (appNodes.countdown) appNodes.countdown.classList.remove('final-minute');
		appNodes.countdownDone.classList.remove('remove');
		if (appNodes.greetingMsg) {
			appNodes.greetingMsg.textContent = `Welcome ${year}! May it shine brighter than ever!`;
		}
		if (crossedMidnight) {
			triggerGrandFinale(true);
		}
		if (timerId) {
			clearInterval(timerId);
			timerId = null;
		}
	}
	
	if (isCelebrationMonth) {
		enterCelebration(displayYear, false);
		return;
	}
	
	function tick() {
		const now = Date.now();
		const diff = targetTime - now;
		if (diff <= 0) {
			const celebrationYear = new Date(now).getFullYear();
			enterCelebration(celebrationYear, wasCountingDown);
			wasCountingDown = false;
			return;
		}
		
		wasCountingDown = true;
		const totalSec = Math.floor(diff / 1000);
		const days = Math.floor(totalSec / 86400);
		const hours = Math.floor((totalSec % 86400) / 3600);
		const minutes = Math.floor((totalSec % 3600) / 60);
		const seconds = totalSec % 60;
		const secStr = pad(seconds);
		
		if (appNodes.countdownDaysWrap && appNodes.countdownDaysSep) {
			const showDays = days > 0;
			appNodes.countdownDaysWrap.classList.toggle('remove', !showDays);
			appNodes.countdownDaysSep.classList.toggle('remove', !showDays);
		}
		if (appNodes.countdownDays) appNodes.countdownDays.textContent = pad(days);
		if (appNodes.countdownHours) appNodes.countdownHours.textContent = pad(hours);
		if (appNodes.countdownMinutes) appNodes.countdownMinutes.textContent = pad(minutes);
		if (appNodes.countdownSeconds) {
			appNodes.countdownSeconds.textContent = secStr;
			if (lastSecStr && lastSecStr !== secStr) {
				appNodes.countdownSeconds.classList.remove('tick');
				void appNodes.countdownSeconds.offsetWidth;
				appNodes.countdownSeconds.classList.add('tick');
			}
			lastSecStr = secStr;
		}
		if (appNodes.countdown) {
			appNodes.countdown.classList.toggle('final-minute', diff <= 60000);
		}
		if (appNodes.countdownProgressFill) {
			const span = diff <= dayMs ? dayMs : Math.max(1, targetTime - seasonStart);
			const pct = MyMath.clamp((1 - diff / span) * 100, 0, 100);
			appNodes.countdownProgressFill.style.width = pct.toFixed(1) + '%';
		}
	}
	
	tick();
	if (Date.now() < targetTime) {
		timerId = setInterval(tick, 1000);
	}
}

function initTapHint() {
	setTimeout(hideTapHint, 6800);
}




// Kick things off.

function setLoadingStatus(status) {
	const el = document.querySelector('.loading-init__status');
	if (el) el.textContent = status;
}

// CodePen profile header doesn't need audio, just initialize.
if (IS_HEADER) {
	init();
} else {
	setLoadingStatus('Lighting up the sky...');
	setTimeout(() => {
		soundManager.preload()
		.then(init, init);
	}, 0);
}