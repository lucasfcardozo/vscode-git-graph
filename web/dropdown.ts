interface DropdownOptionGroup {
	readonly id: string;
	readonly name: string;
	readonly path: string;
	readonly hint?: string;
}

interface DropdownOption {
	readonly name: string;
	readonly value: string;
	readonly hint?: string;
	readonly group?: DropdownOptionGroup;
}

/**
 * Implements the dropdown inputs used in the Git Graph View's top control bar.
 */
class Dropdown {
	private readonly showInfo: boolean;
	private readonly multipleAllowed: boolean;
	private readonly changeCallback: (values: string[]) => void;

	private options: ReadonlyArray<DropdownOption> = [];
	private optionsSelected: boolean[] = [];
	private optionElems: HTMLElement[] = [];
	private groupElems: { [id: string]: HTMLElement } = {};
	private lastSelected: number = 0; // Only used when multipleAllowed === false
	private dropdownVisible: boolean = false;
	private activeOption: number = -1; // The option that is highlighted, and is selected when Enter is pressed
	private lastClicked: number = 0;
	private doubleClickTimeout: NodeJS.Timer | null = null;

	private readonly elem: HTMLElement;
	private readonly currentValueElem: HTMLDivElement;
	private readonly dropdownType: string;
	private readonly menuElem: HTMLDivElement;
	private readonly optionsElem: HTMLDivElement;
	private readonly noResultsElem: HTMLDivElement;
	private readonly filterInput: HTMLInputElement;

	/**
	 * Constructs a Dropdown instance.
	 * @param id The ID of the HTML Element that the dropdown should be rendered in.
	 * @param showInfo Should an information icon be shown on the right of each dropdown item.
	 * @param multipleAllowed Can multiple items be selected.
	 * @param dropdownType The type of content the dropdown is being used for.
	 * @param changeCallback A callback to be invoked when the selected item(s) of the dropdown changes.
	 * @returns The Dropdown instance.
	 */
	constructor(id: string, showInfo: boolean, multipleAllowed: boolean, dropdownType: string, changeCallback: (values: string[]) => void) {
		this.showInfo = showInfo;
		this.multipleAllowed = multipleAllowed;
		this.dropdownType = dropdownType;
		this.changeCallback = changeCallback;
		this.elem = document.getElementById(id)!;

		this.menuElem = document.createElement('div');
		this.menuElem.className = 'dropdownMenu';

		let filter = this.menuElem.appendChild(document.createElement('div'));
		filter.className = 'dropdownFilter';

		this.filterInput = filter.appendChild(document.createElement('input'));
		this.filterInput.className = 'dropdownFilterInput';
		this.filterInput.placeholder = 'Filter ' + dropdownType + '...';
		this.filterInput.setAttribute('aria-label', 'Filter ' + dropdownType);
		this.filterInput.setAttribute('aria-controls', id + 'Options');

		this.optionsElem = this.menuElem.appendChild(document.createElement('div'));
		this.optionsElem.className = 'dropdownOptions';
		this.optionsElem.id = id + 'Options';
		this.optionsElem.setAttribute('role', 'listbox');
		this.optionsElem.setAttribute('aria-label', dropdownType);
		this.optionsElem.setAttribute('aria-multiselectable', multipleAllowed ? 'true' : 'false');

		this.noResultsElem = this.menuElem.appendChild(document.createElement('div'));
		this.noResultsElem.className = 'dropdownNoResults';
		this.noResultsElem.innerHTML = 'No results found.';

		this.currentValueElem = this.elem.appendChild(document.createElement('div'));
		this.currentValueElem.className = 'dropdownCurrentValue';
		this.currentValueElem.tabIndex = 0;
		this.currentValueElem.setAttribute('role', 'button');
		this.currentValueElem.setAttribute('aria-haspopup', 'listbox');
		this.currentValueElem.setAttribute('aria-expanded', 'false');

		alterClass(this.elem, 'multi', multipleAllowed);
		this.elem.appendChild(this.menuElem);

		document.addEventListener('click', (e) => {
			if (!e.target) return;
			if (e.target === this.currentValueElem) {
				if (this.dropdownVisible) {
					this.close();
				} else {
					this.open();
				}
			} else if (this.dropdownVisible) {
				if ((<HTMLElement>e.target).closest('.dropdown') !== this.elem) {
					this.close();
				} else {
					const option = <HTMLElement | null>(<HTMLElement>e.target).closest('.dropdownOption');
					if (option !== null && option.parentNode === this.optionsElem && typeof option.dataset.id !== 'undefined') {
						this.onOptionClick(parseInt(option.dataset.id!));
					}
				}
			}
		}, true);
		document.addEventListener('contextmenu', () => this.close(), true);
		this.filterInput.addEventListener('input', () => {
			this.filter();
			// Once something has been entered, the first match is selected by pressing Enter
			this.setActiveOption(this.filterInput.value !== '' ? this.optionElems.findIndex((elem) => elem.style.display !== 'none') : -1);
		});
		this.currentValueElem.addEventListener('keydown', (e) => {
			if (e.ctrlKey || e.metaKey || !['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
			if (!this.dropdownVisible) this.open();
			handledEvent(e);
		});
		this.menuElem.addEventListener('keydown', (e) => this.onMenuKey(e));
		this.optionsElem.addEventListener('mousemove', (e) => {
			const option = <HTMLElement | null>(<HTMLElement>e.target).closest('.dropdownOption');
			this.setActiveOption(option !== null ? parseInt(option.dataset.id!) : -1);
		});
		this.optionsElem.addEventListener('mouseleave', () => this.setActiveOption(-1));
		this.optionsElem.addEventListener('mousedown', (e) => e.preventDefault()); // Keep the focus in the filter, so the arrow keys can still be used
	}

	/**
	 * Set the options that should be displayed in the dropdown.
	 * @param options An array of the options to display in the dropdown.
	 * @param optionsSelected An array of the selected options in the dropdown.
	 */
	public setOptions(options: ReadonlyArray<DropdownOption>, optionsSelected: string[]) {
		this.options = options;
		this.optionsSelected = [];
		let selectedOption = -1, isSelected;
		for (let i = 0; i < options.length; i++) {
			isSelected = optionsSelected.includes(options[i].value);
			this.optionsSelected[i] = isSelected;
			if (isSelected) {
				selectedOption = i;
			}
		}
		if (selectedOption === -1) {
			selectedOption = 0;
			this.optionsSelected[selectedOption] = true;
		}
		this.lastSelected = selectedOption;
		if (this.dropdownVisible && options.length <= 1) this.close();
		this.render();
		this.clearDoubleClickTimeout();
	}

	/**
	 * Is a value selected in the dropdown (respecting "Show All")
	 * @param value The value to check.
	 * @returns TRUE => The value is selected, FALSE => The value is not selected.
	 */
	public isSelected(value: string) {
		if (this.options.length > 0) {
			if (this.multipleAllowed && this.optionsSelected[0]) {
				// Multiple options can be selected, and "Show All" is selected.
				return true;
			}
			const optionIndex = this.options.findIndex((option) => option.value === value);
			if (optionIndex > -1 && this.optionsSelected[optionIndex]) {
				// The specific option is selected
				return true;
			}
		}
		return false;
	}

	/**
	 * Select a specific value in the dropdown.
	 * @param value The value to select.
	 */
	public selectOption(value: string) {
		const optionIndex = this.options.findIndex((option) => value === option.value);
		if (this.multipleAllowed && optionIndex > -1 && !this.optionsSelected[0] && !this.optionsSelected[optionIndex]) {
			// Select the option with the specified value
			this.optionsSelected[optionIndex] = true;

			// A change has occurred, re-render the dropdown options
			const menuScroll = this.menuElem.scrollTop;
			this.render();
			if (this.dropdownVisible) {
				this.menuElem.scroll(0, menuScroll);
			}
			this.changeCallback(this.getSelectedOptions(false));
		}
	}

	/**
	 * Unselect a specific value in the dropdown.
	 * @param value The value to unselect.
	 */
	public unselectOption(value: string) {
		const optionIndex = this.options.findIndex((option) => value === option.value);
		if (this.multipleAllowed && optionIndex > -1 && (this.optionsSelected[0] || this.optionsSelected[optionIndex])) {
			if (this.optionsSelected[0]) {
				// Show All is currently selected, so unselect it, and select all branch options
				this.optionsSelected[0] = false;
				for (let i = 1; i < this.optionsSelected.length; i++) {
					this.optionsSelected[i] = true;
				}
			}

			// Unselect the option with the specified value
			this.optionsSelected[optionIndex] = false;
			if (this.optionsSelected.every(selected => !selected)) {
				// All items have been unselected, select "Show All"
				this.optionsSelected[0] = true;
			}

			// A change has occurred, re-render the dropdown options
			const menuScroll = this.menuElem.scrollTop;
			this.render();
			if (this.dropdownVisible) {
				this.menuElem.scroll(0, menuScroll);
			}
			this.changeCallback(this.getSelectedOptions(false));
		}
	}

	/**
	 * Refresh the rendered dropdown to apply style changes.
	 */
	public refresh() {
		if (this.options.length > 0) this.render();
	}

	/**
	 * Is the dropdown currently open (i.e. is the list of options visible).
	 * @returns TRUE => The dropdown is open, FALSE => The dropdown is not open
	 */
	public isOpen() {
		return this.dropdownVisible;
	}

	/**
	 * Open the dropdown.
	 */
	private open() {
		this.dropdownVisible = true;
		this.filterInput.value = '';
		this.setActiveOption(-1);
		this.filter();
		this.elem.classList.add('dropdownOpen');
		this.currentValueElem.setAttribute('aria-expanded', 'true');
		this.filterInput.focus();
	}

	/**
	 * Close the dropdown.
	 */
	public close() {
		if (!this.dropdownVisible) return;
		if (this.menuElem.contains(document.activeElement)) this.currentValueElem.focus();
		this.elem.classList.remove('dropdownOpen');
		this.currentValueElem.setAttribute('aria-expanded', 'false');
		this.dropdownVisible = false;
		this.clearDoubleClickTimeout();
	}

	/**
	 * Handle a key that was pressed while the dropdown is open.
	 * @param e The keyboard event.
	 */
	private onMenuKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			if (e.ctrlKey || e.metaKey) return;
			const options = this.optionElems.map((_, i) => i).filter((i) => this.optionElems[i].style.display !== 'none'), index = options.indexOf(this.activeOption);
			if (options.length > 0) {
				this.setActiveOption(e.key === 'ArrowDown' ? options[index < options.length - 1 ? index + 1 : 0] : options[index > 0 ? index - 1 : options.length - 1]);
				this.optionElems[this.activeOption].scrollIntoView({ block: 'nearest' });
			}
			handledEvent(e);
		} else if ((e.keyCode ? e.keyCode === 13 : e.key === 'Enter') && this.activeOption > -1) {
			this.clearDoubleClickTimeout(); // Pressing Enter twice isn't a double click
			if (!e.repeat) this.onOptionClick(this.activeOption);
			this.clearDoubleClickTimeout();
			handledEvent(e);
		} else if (e.key === 'Escape') {
			this.close();
			handledEvent(e);
		} else if (e.key === 'Tab') {
			this.close(); // Returns the focus to the current value, so that the default behaviour continues from there
		}
	}

	/**
	 * Highlight an option of the dropdown.
	 * @param option The index of the option, or -1 if no option should be highlighted.
	 */
	private setActiveOption(option: number) {
		if (this.activeOption > -1 && this.activeOption < this.optionElems.length) {
			this.optionElems[this.activeOption].classList.remove(CLASS_FOCUSSED);
		}
		this.activeOption = option < this.optionElems.length ? option : -1;
		if (this.activeOption > -1) {
			this.optionElems[this.activeOption].classList.add(CLASS_FOCUSSED);
			this.filterInput.setAttribute('aria-activedescendant', this.optionElems[this.activeOption].id);
		} else {
			this.filterInput.removeAttribute('aria-activedescendant');
		}
	}

	/**
	 * Render the dropdown.
	 */
	private render() {
		this.elem.classList.add('loaded');

		const curValueText = formatCommaSeparatedList(this.getSelectedOptions(true));
		const selectedValues = this.getSelectedOptions(false);
		// A single selected value is identified by its full path in the tooltip, so the dropdown doesn't need to be opened to know which one it is
		this.currentValueElem.title = this.dropdownType + ': ' + (this.showInfo && selectedValues.length === 1 ? selectedValues[0] : curValueText);
		this.currentValueElem.innerHTML = escapeHtml(curValueText);
		this.currentValueElem.setAttribute('aria-label', this.currentValueElem.title);

		let html = '', prevGroupId: string | null = null;
		for (let i = 0; i < this.options.length; i++) {
			const group = this.options[i].group;
			if (typeof group !== 'undefined' && group.id !== prevGroupId) {
				// The first option of a group is preceded by a heading, which isn't selectable (it has no data-id).
				html += '<div class="dropdownOptionGroupHeader" data-group="' + escapeHtml(group.id) + '" title="' + escapeHtml(group.path) + '">' +
					escapeHtml(group.name) + (typeof group.hint === 'string' && group.hint !== '' ? '<span class="dropdownOptionHint">' + escapeHtml(group.hint) + '</span>' : '') +
					'</div>';
			}
			prevGroupId = typeof group !== 'undefined' ? group.id : null;

			const escapedName = escapeHtml(this.options[i].name);
			html += '<div class="dropdownOption' + (this.optionsSelected[i] ? ' ' + CLASS_SELECTED : '') + (typeof group !== 'undefined' ? ' grouped' : '') + '" role="option" aria-selected="' + this.optionsSelected[i] + '" id="' + this.optionsElem.id + i + '" data-id="' + i + '" title="' + escapedName + '">' +
				(this.multipleAllowed && this.optionsSelected[i] ? '<div class="dropdownOptionMultiSelected">' + SVG_ICONS.check + '</div>' : '') +
				escapedName + (typeof this.options[i].hint === 'string' && this.options[i].hint !== '' ? '<span class="dropdownOptionHint">' + escapeHtml(this.options[i].hint!) + '</span>' : '') +
				(this.showInfo ? '<div class="dropdownOptionInfo" title="' + escapeHtml(this.options[i].value) + '">' + SVG_ICONS.info + '</div>' : '') +
				'</div>';
		}
		this.optionsElem.className = 'dropdownOptions' + (this.showInfo ? ' showInfo' : '');
		this.optionsElem.innerHTML = html;

		this.optionElems = [];
		this.groupElems = {};
		for (let i = 0; i < this.optionsElem.children.length; i++) {
			const child = <HTMLElement>this.optionsElem.children[i];
			if (typeof child.dataset.id !== 'undefined') {
				this.optionElems[parseInt(child.dataset.id)] = child;
			} else if (typeof child.dataset.group !== 'undefined') {
				this.groupElems[child.dataset.group] = child;
			}
		}

		this.filterInput.style.display = 'none';
		this.noResultsElem.style.display = 'none';
		this.menuElem.style.cssText = 'opacity:0; display:block;';
		// Width must be at least 138px for the filter element.
		// Don't need to add 12px if showing (info icons or multi checkboxes) and the scrollbar isn't needed. The scrollbar isn't needed if: menuElem height + filter input (29px) < 315px
		const menuElemRect = this.menuElem.getBoundingClientRect();
		this.currentValueElem.style.width = Math.max(Math.ceil(menuElemRect.width) + ((this.showInfo || this.multipleAllowed) && menuElemRect.height < 286 ? 0 : 12), 138) + 'px';
		this.menuElem.style.cssText = 'right:0; overflow-y:auto; max-height:305px;'; // Max height for the dropdown (excluding its padding & border) is [filter (29px) + 11.5 * dropdown item (24px) = 305px]
		if (this.dropdownVisible) this.filter();
		this.setActiveOption(this.activeOption);
	}

	/**
	 * Filter the options displayed in the dropdown list, based on the filter criteria specified by the user.
	 */
	private filter() {
		const val = this.filterInput.value.toLowerCase();
		const groupMatches: { [id: string]: boolean } = {};
		let match, matches = false;
		for (let i = 0; i < this.options.length; i++) {
			const option = this.options[i];
			// The value is included in the filter criteria, so a repository can be found by its full path (and not only by its abbreviated name).
			match = option.name.toLowerCase().indexOf(val) > -1 ||
				option.value.toLowerCase().indexOf(val) > -1 ||
				(typeof option.hint === 'string' && option.hint.toLowerCase().indexOf(val) > -1) ||
				(typeof option.group !== 'undefined' && option.group.name.toLowerCase().indexOf(val) > -1);
			this.optionElems[i].style.display = match ? 'block' : 'none';
			if (!match) continue;
			if (typeof option.group !== 'undefined') groupMatches[option.group.id] = true;
			matches = true;
		}

		const groupIds = Object.keys(this.groupElems);
		for (let i = 0; i < groupIds.length; i++) {
			this.groupElems[groupIds[i]].style.display = groupMatches[groupIds[i]] ? 'block' : 'none';
		}
		this.filterInput.style.display = 'block';
		this.noResultsElem.style.display = matches ? 'none' : 'block';
	}

	/**
	 * Get the name of an option, qualified by the name of its group. Used when the dropdown is closed, so the selected value
	 * identifies which repository it belongs to (the name of a grouped option is only distinct within its own group).
	 * @param option The index of the option.
	 * @returns The qualified name.
	 */
	private getQualifiedName(option: number) {
		const group = this.options[option].group;
		return typeof group !== 'undefined' ? group.name + ' \u203A ' + this.options[option].name : this.options[option].name;
	}

	/**
	 * Get an array of the selected dropdown options.
	 * @param names TRUE => Return the names of the selected options, FALSE => Return the values of the selected options.
	 * @returns The array of the selected options.
	 */
	private getSelectedOptions(names: boolean) {
		let selected = [];
		if (this.multipleAllowed && this.optionsSelected[0]) {
			// Note: Show All is always the first option (0 index) when multiple selected items are allowed
			return [names ? this.getQualifiedName(0) : this.options[0].value];
		}
		for (let i = 0; i < this.options.length; i++) {
			if (this.optionsSelected[i]) selected.push(names ? this.getQualifiedName(i) : this.options[i].value);
		}
		return selected;
	}

	/**
	 * Select a dropdown option.
	 * @param option The index of the option to select.
	 */
	private onOptionClick(option: number) {
		// Note: Show All is always the first option (0 index) when multiple selected items are allowed
		let change = false;
		let doubleClick = this.doubleClickTimeout !== null && this.lastClicked === option;
		if (this.doubleClickTimeout !== null) this.clearDoubleClickTimeout();

		if (doubleClick) {
			// Double click
			if (this.multipleAllowed && option === 0) {
				for (let i = 1; i < this.optionsSelected.length; i++) {
					this.optionsSelected[i] = !this.optionsSelected[i];
				}
				change = true;
			}
		} else {
			// Single Click
			if (this.multipleAllowed) {
				// Multiple dropdown options can be selected
				if (option === 0) {
					// Show All was selected
					if (!this.optionsSelected[0]) {
						this.optionsSelected[0] = true;
						for (let i = 1; i < this.optionsSelected.length; i++) {
							this.optionsSelected[i] = false;
						}
						change = true;
					}
				} else {
					if (this.optionsSelected[0]) {
						// Deselect "Show All" if it is enabled
						this.optionsSelected[0] = false;
					}

					this.optionsSelected[option] = !this.optionsSelected[option];

					if (this.optionsSelected.every(selected => !selected)) {
						// All items have been unselected, select "Show All"
						this.optionsSelected[0] = true;
					}
					change = true;
				}
			} else {
				// Only a single dropdown option can be selected
				this.close();
				if (this.lastSelected !== option) {
					this.optionsSelected[this.lastSelected] = false;
					this.optionsSelected[option] = true;
					this.lastSelected = option;
					change = true;
				}
			}

			if (change) {
				// If a change has occurred, trigger the callback
				this.changeCallback(this.getSelectedOptions(false));
			}
		}

		if (change) {
			// If a change has occurred, re-render the dropdown elements
			let menuScroll = this.menuElem.scrollTop;
			this.render();
			if (this.dropdownVisible) this.menuElem.scroll(0, menuScroll);
		}

		this.lastClicked = option;
		this.doubleClickTimeout = setTimeout(() => {
			this.clearDoubleClickTimeout();
		}, 500);
	}

	/**
	 * Clear the timeout used to detect double clicks.
	 */
	private clearDoubleClickTimeout() {
		if (this.doubleClickTimeout !== null) {
			clearTimeout(this.doubleClickTimeout);
			this.doubleClickTimeout = null;
		}
	}
}
