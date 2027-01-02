/* The subset of the theme variables provided by VS Code that is used by the Git Graph View. Variables that VS Code leaves undefined in a theme are omitted. */
const THEME_BASE = {
	'font-family': '"Segoe WPC", "Segoe UI", system-ui, sans-serif', 'font-size': '13px', 'editor-font-family': 'Consolas, "Courier New", monospace'
};
const THEMES = {
	// Dark 2026 & Light 2026
	'dark-2026': {
		'button-secondaryBorder': '#333536', 'charts-red': '#EF8773', 'charts-blue': '#57A3F8', 'charts-orange': '#CD861A', 'charts-green': '#86CF86', 'charts-purple': '#AD80D7', 'errorForeground': '#F48771', 'editorWidget-foreground': '#BFBFBF', 'inputValidation-errorBackground': '#3A1D1D', 'inputValidation-errorBorder': '#BE1100',
		'editor-background': '#121314', 'editor-foreground': '#BBBEBF', 'foreground': '#bfbfbf', 'descriptionForeground': '#8C8C8C', 'focusBorder': '#3994BCB3', 'panel-border': '#2A2B2C', 'widget-border': '#2A2B2C', 'widget-shadow': 'rgba(0,0,0,0.36)', 'scrollbar-shadow': '#191B1D4D', 'textPreformat-foreground': '#8C8C8C', 'textPreformat-background': '#262626',
		'menu-background': '#202122', 'menu-foreground': '#bfbfbf', 'menu-selectionBackground': '#3994BC26', 'menu-selectionForeground': '#bfbfbf', 'menu-border': '#2A2B2C', 'menu-separatorBackground': '#2A2B2C',
		'editorWidget-background': '#202122', 'editorWidget-border': '#2A2B2C', 'editorSuggestWidget-foreground': '#bfbfbf', 'toolbar-hoverBackground': 'rgba(90,93,94,0.31)', 'toolbar-activeBackground': '#FFFFFF33',
		'input-background': '#191A1B', 'input-border': '#333536', 'input-foreground': '#bfbfbf', 'input-placeholderForeground': '#555555', 'inputOption-activeBorder': '#2A2B2C', 'inputOption-activeBackground': '#313233',
		'button-background': '#297AA0', 'button-foreground': '#FFFFFF', 'button-hoverBackground': '#2B7DA3', 'button-border': '#297AA0', 'button-secondaryBackground': '#00000000', 'button-secondaryForeground': '#CCCCCC', 'button-secondaryHoverBackground': '#FFFFFF10',
		'list-hoverBackground': '#FFFFFF14', 'list-inactiveSelectionBackground': '#2C2D2E', 'textLink-foreground': '#48A0C7', 'textLink-activeForeground': '#53A5CA', 'editor-findMatchHighlightBackground': '#27678280',
		'gitDecoration-addedResourceForeground': '#73c991', 'gitDecoration-modifiedResourceForeground': '#e5ba7d', 'gitDecoration-deletedResourceForeground': '#f48771'
	},
	'light-2026': {
		'button-secondaryBorder': '#EAEAEA', 'charts-red': '#AD0707', 'charts-blue': '#1A5CFF', 'charts-orange': '#D18616', 'charts-green': '#388A34', 'charts-purple': '#652D90', 'errorForeground': '#AD0707', 'editorWidget-foreground': '#202020', 'inputValidation-errorBackground': '#FDEDED', 'inputValidation-errorBorder': '#AD0707',
		'editor-background': '#FFFFFF', 'editor-foreground': '#202020', 'foreground': '#202020', 'descriptionForeground': '#606060', 'focusBorder': '#0069CC', 'panel-border': '#F0F1F2', 'widget-border': '#E2E2E5', 'widget-shadow': '#00000000', 'scrollbar-shadow': '#00000000', 'textPreformat-foreground': '#3B3B3B', 'textPreformat-background': '#0000001F',
		'menu-background': '#FAFAFD', 'menu-foreground': '#202020', 'menu-selectionBackground': '#0069CC1A', 'menu-selectionForeground': '#202020', 'menu-border': '#E4E5E6', 'menu-separatorBackground': '#EEEEF1',
		'editorWidget-background': '#FAFAFD', 'editorWidget-border': '#E4E5E6', 'editorSuggestWidget-foreground': '#202020', 'toolbar-hoverBackground': '#0000001F', 'toolbar-activeBackground': '#D6D6D8',
		'input-background': '#FFFFFF', 'input-border': '#D8D8D866', 'input-foreground': '#202020', 'input-placeholderForeground': '#999999', 'inputOption-activeBorder': '#F0F1F2', 'inputOption-activeBackground': '#D6D6D6',
		'button-background': '#0069CC', 'button-foreground': '#FFFFFF', 'button-hoverBackground': '#0063C1', 'button-border': '#0069CC', 'button-secondaryBackground': '#EAEAEA', 'button-secondaryForeground': '#202020', 'button-secondaryHoverBackground': '#F2F3F4',
		'list-hoverBackground': '#00000014', 'list-inactiveSelectionBackground': '#DADADA99', 'textLink-foreground': '#0069CC', 'textLink-activeForeground': '#0069CC', 'editor-findMatchHighlightBackground': '#0069CC1A',
		'gitDecoration-addedResourceForeground': '#587c0c', 'gitDecoration-modifiedResourceForeground': '#667309', 'gitDecoration-deletedResourceForeground': '#ad0707'
	},
	// Dark Modern
	'dark': {
		'button-secondaryBorder': 'rgba(204,204,204,0.15)', 'charts-red': '#F14C4C', 'charts-blue': '#59A4F9', 'charts-orange': '#D18616', 'charts-green': '#89D185', 'charts-purple': '#B180D7', 'errorForeground': '#F85149', 'editorWidget-foreground': '#CCCCCC', 'inputValidation-errorBackground': '#5A1D1D', 'inputValidation-errorBorder': '#BE1100',
		'editor-background': '#1F1F1F', 'editor-foreground': '#CCCCCC', 'foreground': '#CCCCCC', 'descriptionForeground': '#9D9D9D', 'focusBorder': '#0078D4', 'panel-border': '#2B2B2B', 'widget-border': '#313131', 'widget-shadow': 'rgba(0,0,0,0.36)', 'scrollbar-shadow': '#000000', 'textPreformat-foreground': '#D0D0D0', 'textPreformat-background': '#3C3C3C',
		'menu-background': '#1F1F1F', 'menu-foreground': '#CCCCCC', 'menu-selectionBackground': '#0078D4', 'menu-selectionForeground': '#FFFFFF', 'menu-border': '#454545', 'menu-separatorBackground': '#454545',
		'editorWidget-background': '#202020', 'editorWidget-border': '#454545', 'editorSuggestWidget-foreground': '#CCCCCC', 'toolbar-hoverBackground': 'rgba(90,93,94,0.31)', 'toolbar-activeBackground': 'rgba(99,102,103,0.31)',
		'input-background': '#313131', 'input-border': '#3C3C3C', 'input-foreground': '#CCCCCC', 'input-placeholderForeground': '#989898', 'inputOption-activeBorder': '#2488DB', 'inputOption-activeBackground': 'rgba(36,137,219,0.51)',
		'button-background': '#0078D4', 'button-foreground': '#FFFFFF', 'button-hoverBackground': '#026EC1', 'button-border': '#FFFFFF1A', 'button-secondaryBackground': '#00000000', 'button-secondaryForeground': '#CCCCCC', 'button-secondaryHoverBackground': '#2B2B2B',
		'list-hoverBackground': '#2A2D2E', 'list-inactiveSelectionBackground': '#37373D', 'textLink-foreground': '#4DAAFC', 'textLink-activeForeground': '#4DAAFC', 'editor-findMatchHighlightBackground': 'rgba(234,92,0,0.33)',
		'gitDecoration-addedResourceForeground': '#81B88B', 'gitDecoration-modifiedResourceForeground': '#E2C08D', 'gitDecoration-deletedResourceForeground': '#C74E39'
	},
	// Light Modern
	'light': {
		'button-secondaryBorder': 'rgba(59,59,59,0.15)', 'charts-red': '#E51400', 'charts-blue': '#0063D3', 'charts-orange': '#D18616', 'charts-green': '#388A34', 'charts-purple': '#652D90', 'errorForeground': '#F85149', 'editorWidget-foreground': '#3B3B3B', 'inputValidation-errorBackground': '#F2DEDE', 'inputValidation-errorBorder': '#BE1100',
		'editor-background': '#FFFFFF', 'editor-foreground': '#3B3B3B', 'foreground': '#3B3B3B', 'descriptionForeground': '#3B3B3B', 'focusBorder': '#005FB8', 'panel-border': '#E5E5E5', 'widget-border': '#E5E5E5', 'widget-shadow': 'rgba(0,0,0,0.16)', 'scrollbar-shadow': '#DDDDDD', 'textPreformat-foreground': '#3B3B3B', 'textPreformat-background': 'rgba(0,0,0,0.12)',
		'menu-background': '#FFFFFF', 'menu-foreground': '#3B3B3B', 'menu-selectionBackground': '#005FB8', 'menu-selectionForeground': '#FFFFFF', 'menu-border': '#CECECE', 'menu-separatorBackground': '#D4D4D4',
		'editorWidget-background': '#F8F8F8', 'editorWidget-border': '#C8C8C8', 'editorSuggestWidget-foreground': '#3B3B3B', 'toolbar-hoverBackground': 'rgba(184,184,184,0.31)', 'toolbar-activeBackground': 'rgba(166,166,166,0.31)',
		'input-background': '#FFFFFF', 'input-border': '#CECECE', 'input-foreground': '#3B3B3B', 'input-placeholderForeground': '#767676', 'inputOption-activeBorder': '#005FB8', 'inputOption-activeBackground': '#BED6ED',
		'button-background': '#005FB8', 'button-foreground': '#FFFFFF', 'button-hoverBackground': '#0258A8', 'button-border': 'rgba(0,0,0,0.1)', 'button-secondaryBackground': '#E5E5E5', 'button-secondaryForeground': '#3B3B3B', 'button-secondaryHoverBackground': '#CCCCCC',
		'list-hoverBackground': '#F2F2F2', 'list-inactiveSelectionBackground': '#E4E6F1', 'textLink-foreground': '#005FB8', 'textLink-activeForeground': '#005FB8', 'editor-findMatchHighlightBackground': 'rgba(234,92,0,0.33)',
		'gitDecoration-addedResourceForeground': '#587C0C', 'gitDecoration-modifiedResourceForeground': '#895503', 'gitDecoration-deletedResourceForeground': '#AD0707'
	},
	'hc-dark': {
		'button-secondaryBorder': '#6FC3DF', 'charts-red': '#F48771', 'charts-blue': '#59A4F9', 'charts-orange': '#AB5A00', 'charts-green': '#89D185', 'charts-purple': '#B180D7', 'errorForeground': '#F48771', 'editorWidget-foreground': '#FFFFFF', 'inputValidation-errorBackground': '#000000', 'inputValidation-errorBorder': '#6FC3DF',
		'editor-background': '#000000', 'editor-foreground': '#FFFFFF', 'foreground': '#FFFFFF', 'descriptionForeground': 'rgba(255,255,255,0.7)', 'contrastBorder': '#6FC3DF', 'contrastActiveBorder': '#F38518', 'focusBorder': '#F38518', 'panel-border': '#6FC3DF', 'widget-border': '#6FC3DF', 'textPreformat-foreground': '#000000', 'textPreformat-background': '#FFFFFF',
		'menu-background': '#000000', 'menu-foreground': '#FFFFFF', 'menu-selectionBorder': '#F38518', 'menu-border': '#6FC3DF', 'menu-separatorBackground': '#6FC3DF',
		'editorWidget-background': '#0C141F', 'editorWidget-border': '#6FC3DF', 'editorSuggestWidget-foreground': '#FFFFFF',
		'input-background': '#000000', 'input-border': '#6FC3DF', 'input-foreground': '#FFFFFF', 'input-placeholderForeground': 'rgba(255,255,255,0.7)', 'inputOption-activeBorder': '#6FC3DF', 'inputOption-activeBackground': 'rgba(0,0,0,0)',
		'button-background': '#000000', 'button-foreground': '#FFFFFF', 'button-border': '#6FC3DF', 'button-secondaryForeground': '#FFFFFF',
		'list-hoverBackground': 'rgba(255,255,255,0.1)', 'textLink-foreground': '#21A6FF', 'textLink-activeForeground': '#21A6FF', 'editor-findMatchHighlightBorder': '#F38518',
		'gitDecoration-addedResourceForeground': '#A1E3AD', 'gitDecoration-modifiedResourceForeground': '#E2C08D', 'gitDecoration-deletedResourceForeground': '#C74E39'
	},
	'hc-light': {
		'button-secondaryBorder': '#0F4A85', 'charts-red': '#B5200D', 'charts-blue': '#0063D3', 'charts-orange': '#0F4A85', 'charts-green': '#374E06', 'charts-purple': '#652D90', 'errorForeground': '#B5200D', 'editorWidget-foreground': '#292929', 'inputValidation-errorBackground': '#FFFFFF', 'inputValidation-errorBorder': '#0F4A85',
		'editor-background': '#FFFFFF', 'editor-foreground': '#292929', 'foreground': '#292929', 'descriptionForeground': 'rgba(41,41,41,0.7)', 'contrastBorder': '#0F4A85', 'contrastActiveBorder': '#006BBD', 'focusBorder': '#006BBD', 'panel-border': '#0F4A85', 'widget-border': '#0F4A85', 'textPreformat-foreground': '#FFFFFF', 'textPreformat-background': '#09345F',
		'menu-background': '#FFFFFF', 'menu-foreground': '#292929', 'menu-selectionBorder': '#006BBD', 'menu-border': '#0F4A85', 'menu-separatorBackground': '#0F4A85',
		'editorWidget-background': '#FFFFFF', 'editorWidget-border': '#0F4A85', 'editorSuggestWidget-foreground': '#292929',
		'input-background': '#FFFFFF', 'input-border': '#0F4A85', 'input-foreground': '#292929', 'input-placeholderForeground': 'rgba(41,41,41,0.7)', 'inputOption-activeBorder': '#0F4A85', 'inputOption-activeBackground': 'rgba(0,0,0,0)',
		'button-background': '#0F4A85', 'button-foreground': '#FFFFFF', 'button-hoverBackground': '#0F4A85', 'button-border': '#0F4A85', 'button-secondaryBackground': '#FFFFFF', 'button-secondaryForeground': '#292929', 'button-secondaryHoverBackground': '#FFFFFF',
		'list-hoverBackground': 'rgba(15,74,133,0.1)', 'textLink-foreground': '#0F4A85', 'textLink-activeForeground': '#0F4A85', 'editor-findMatchHighlightBorder': '#006BBD',
		'gitDecoration-addedResourceForeground': '#374E06', 'gitDecoration-modifiedResourceForeground': '#895503', 'gitDecoration-deletedResourceForeground': '#AD0707'
	},
	// Only the variables that have always been provided by VS Code, to check the fallback values
	'minimal': {
		'editor-background': '#1E1E1E', 'editor-foreground': '#D4D4D4', 'foreground': '#CCCCCC', 'focusBorder': '#007FD4', 'widget-shadow': '#000000', 'scrollbar-shadow': '#000000', 'textPreformat-foreground': '#D7BA7D', 'textPreformat-background': 'rgba(255,255,255,0.1)',
		'menu-background': '#252526', 'menu-foreground': '#CCCCCC', 'menu-selectionBackground': '#094771', 'menu-selectionForeground': '#FFFFFF', 'menu-separatorBackground': '#BBBBBB',
		'editorWidget-background': '#252526', 'editorSuggestWidget-foreground': '#D4D4D4', 'input-background': '#3C3C3C', 'input-foreground': '#CCCCCC', 'input-placeholderForeground': '#A6A6A6', 'inputOption-activeBorder': '#007ACC',
		'button-background': '#0E639C', 'button-foreground': '#FFFFFF', 'button-hoverBackground': '#1177BB', 'textLink-foreground': '#3794FF', 'textLink-activeForeground': '#3794FF', 'editor-findMatchHighlightBackground': 'rgba(234,92,0,0.33)',
		'gitDecoration-addedResourceForeground': '#81B88B', 'gitDecoration-modifiedResourceForeground': '#E2C08D', 'gitDecoration-deletedResourceForeground': '#C74E39'
	}
};

const PARAMS = new URLSearchParams(location.search), THEME = PARAMS.get('theme') || 'dark', SCENE = PARAMS.get('scene') || 'graph';
[THEME_BASE, THEMES[THEME]].forEach((vars) => Object.keys(vars).forEach((name) => document.documentElement.style.setProperty('--vscode-' + name, vars[name])));
document.documentElement.style.backgroundColor = 'var(--vscode-editor-background)';
document.body.className = { 'light': 'vscode-light', 'light-2026': 'vscode-light', 'hc-dark': 'vscode-high-contrast', 'hc-light': 'vscode-high-contrast vscode-high-contrast-light' }[THEME] || 'vscode-dark';
