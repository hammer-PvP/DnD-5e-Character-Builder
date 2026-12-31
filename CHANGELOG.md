## 1.0.2 — The buttons of the sheet

The buttons of Character Builder now also appear on the character sheet of Tidy 5e Sheets, and the button that starts a character has the size of the others. The steps, the rules and what is saved are the same as in 1.0.1.

**Before you update:** back up your world. Characters are not changed by the update, and a creation or a Level Up that is in progress continues.

**Added: Tidy 5e Sheets**

- **The same buttons, in the same order.** Short Rest, Long Rest and Start Character Builder or Level Up are side by side. Survival Status and Scribe Spell are above them when the character has them. Before, Character Builder added no button to this sheet.
- **The look of Tidy.** The buttons use the style of its own rest buttons, in the light and dark themes. The glow of what is available and the colors of Survival Status stay.
- **GM-Managed Rest Availability** shows on the rest buttons of Tidy which rest is granted and which is locked.
- **The class area** offers Start Character Builder in place of Add Class, and hides the native buttons that add a class or subclass, as on the D&D5e sheet.

**Changed: both sheets**

- **Start Character Builder is a square button.** It takes the place and the size of the Level Up button, because a character uses only one of them at a time. Only the icon changes.

Requires Foundry VTT 14.367 or newer, D&D5e 6.0.0 to 6.1.999 and libWrapper 1.13.5.1 or newer. Tidy 5e Sheets is optional.

## 1.0.1 — Choices of the species at level 1

A fix for species that carry their own choices at level 1, as some books and translated compendiums build them. Nothing else changes: species that already worked ask the same choices as before.

**Before you update:** back up your world. Characters are not changed by the update, and a creation that is in progress continues.

**Fixed: some species stopped Class Features with a choice that was never shown**

- **What happened.** Origin Features did not see what the species itself gives at level 1. It asked nothing and let the player go on. Class Features then refused to continue with "Complete this choice", under a class that was already complete. The species of the Player's Handbook were not affected, because their lineages are features of their own. It was reported with the High Elf and the Drow of a Brazilian Portuguese compendium, which ask for the Spellcasting Ability at level 1.
- **Now.** Origin Features also reads level 1 of the species. The choice appears there with the others, and Continue waits for it. What the species gives at that level, such as a cantrip or a resistance, is listed there too.
- **A character that was stopped can go on.** Open the creation again: Class Features shows the missing choice. Going back to Origin Features to answer it there also works.

**Changed**

- **Nothing of the species or background stays hidden.** If one of their choices is still open when the class is chosen, Class Features shows it under the name of the species or background instead of only refusing to continue. The confirmed origin stays as it is.

Requires Foundry VTT 14.367 or newer, D&D5e 6.0.0 to 6.1.999 and libWrapper 1.13.5.1 or newer.

## 1.0.0 — Full screen

Character creation and Level Up now use the whole screen beside the chat, every list looks and works the same, and choices answer at once. The steps, the rules and what is saved are the same as in 0.14.0, except for the fix below.

**Before you update:** back up your world. Characters are not changed by the update. A creation or a Level Up that is in progress continues, and it can also continue in 0.14.0 if you go back.

**The new screen**

- **Full screen beside the chat.** Character creation and Level Up fill the area beside the sidebar and follow it when it opens, closes or changes size. The chat tab opens with them, so the rolls and the conversation stay in sight.
- **Everything around the center.** Back and Continue are together at the top, the steps are on the left, the choices in the middle and the details on the right. On a very large screen everything grows together. On a small screen the details go below the choices, and the lists scroll.
- **Details without a click.** Rest the mouse on a background, species, class, subclass, feat, feature, Eldritch Invocation, beast form, spell or item to read about it, also inside an open list. Spells show their casting time, range, components and duration. When the mouse leaves, Details go back to the selected option.
- **See the Map** hides Character Builder and keeps the choices. A button at the bottom of the screen brings it back.
- **Window** turns the full screen into a window that can be moved and resized, with the same layout. Each person's preference is remembered in their browser.
- **Other windows stay in front.** A sheet, a roll prompt, the shop or a confirmation that opens meanwhile is not covered by a click on Character Builder. Windows that were already open stay behind it.

**Lists and blocked options**

- **All lists look and work the same,** in character creation, Level Up, Character Keeper, the GM settings and tools, and the choice of a spell slot in the chat. Every list has a search field and an icon for each option. An option without an icon shows the one of the feature that asks for the choice.
- **A blocked option shows a short reason with a lock,** such as Already prepared. Point at it to read the whole reason at the top of Details, or in the tooltip in a window without Details.
- **Lists keep their place** after a choice.

**Character creation**

- **Backgrounds are open cards** beside the Ability Scores, with their icons, instead of a drop-down list.
- **Spells have one search field**, a new school filter and the counters of every list at the top.
- **Starting Equipment** goes on with the same Continue button as the other steps, and the shop button is in the cart.
- **The background bonus** follows each click at once.

**Level Up**

- **This level** is a new panel with what was already chosen: the class, the Hit Points, the subclass or feat, the features and the spells.
- **One window for each character.** The arrow on the sheet brings back the Level Up that is already open or hidden, with its choices, instead of opening it again.
- **A new class is selected with one click on its card** and confirmed with the button at the top. A class of the character still goes on with the button on its card.
- **Class Progression.** The Hit Points are the first block. The list of subclasses or feats has its choices beside it, and the card is marked as soon as it is selected.
- **Ability points follow each click at once,** in an Ability Score Improvement, a feat or an Epic Boon. The level is read once, after the last point, instead of after every click.
- **Class Features and Spells.** New Eldritch Invocations are side by side, and each list has its search and filters on one line. The Spells step no longer writes a sentence about zero spells.

**Fixed: a new multiclass could receive a choice of a later class level**

- **What happened.** Taking the first level of Fighter or Barbarian at character level 5 offered the Weapon Mastery of class level 4 too, when the species or a feat of the character also gave something at that level. Other features could be affected at higher levels, such as the spells of a subclass.
- **Now** a class feature gives only what the level of its class gives. Species and feats still count the level of the character.
- **Characters that already received such a choice keep it.** When the class reaches the right level, that choice counts and is not offered again, so the total becomes correct there. The simplest is to leave it. If the GM takes it off the sheet before that, the GM has to add it back at that level.

Requires Foundry VTT 14.367 or newer, D&D5e 6.0.0 to 6.1.999 and libWrapper 1.13.5.1 or newer.

## 0.14.0 — Brazilian Portuguese

Character Builder now speaks Brazilian Portuguese. It follows the language that each person chose in Foundry, so there is nothing to turn on in the module.

**Before you update:** back up your world. Finished characters are not changed by the update.

- **Everything that Character Builder says is translated:** creation, Level Up, the shop, Character Keeper, the settings, the tutorial, the notices and the chat messages.
- **The language belongs to each person.** In Foundry, open **Game Settings > Configure Settings > Core > Language Preference** and choose **Português (Brasil)**. A GM in Portuguese and a player in English can share a table.
- **Names stay as the books give them.** Classes, subclasses, features, spells and items keep their names, so the screens match the sheet. The names of skills, conditions, languages and other parts of D&D5e follow the language of the D&D5e system.
- **Kinds of proficiency, kinds of Advancement and abilities**, which D&D5e writes in English, are translated on the Character Builder screens. A module that translates D&D5e keeps its own words.
- **Labels on the character sheet** appear in the language of the person who looks at them. A chat message keeps the language of the person who sent it.
- **Buttons and columns** have room for longer words.
- **In English**, some last texts moved to the language file, such as the search fields of Level Up. Their words are the same.

Requires Foundry VTT 14.367 or newer, D&D5e 6.0.0 to 6.1.999 and libWrapper 1.13.5.1 or newer.

## 0.13.3 — Ready for other languages

The texts of Character Builder moved from the code to its language file. Nothing looks or works differently: this version prepares the translation to Brazilian Portuguese, which comes next.

**Before you update:** back up your world. Finished characters are not changed by the update.

- **Every window, notice and chat message** now reads its words from `lang/en.json`.
- **The rules no longer read those words.** Hidden options, returning to the right screen after a refused choice, and the locks of Character Keeper use internal marks, so a translation cannot break them.
- **Labels on the character sheet** stay stored in English, because everyone shares the sheet. Only what each person sees will follow their language.

Requires Foundry VTT 14.367 or newer, D&D5e 6.0.0 to 6.1.999 and libWrapper 1.13.5.1 or newer.

## 0.13.2 — Faster choices, safer saves, and rests for the Xamã

Choices respond at once, a lost connection no longer leaves a step half-saved, and the Xamã prepares spells and recovers in Character Keeper.

**Before you update:** back up your world. A character creation or Level Up that is still open can be continued. Finished characters are not changed by the update.

### Creation and Level Up

- **Choices appear at once.** Character Builder saves the whole step when you press **Continue**, instead of saving after every click.
- **Every list keeps its own place.** With two lists side by side, such as the skills of a Custom Background, choosing in the right one no longer moves the choice to the left one.
- **An open list stays open** while the window updates.
- **+ and −** count every click, also in the shop.
- **Lost connection:** the step returns to the last confirmed point, with nothing half-saved. If **Continue** cannot save, the window says so and stays where it is.
- **Closing the window** saves what is marked. Rolled Ability Scores, Hit Points and starting gold are saved as soon as they are rolled.
- The browser console (F12) shows how long the window took to follow each choice.

### Ability Scores

- **Manual, Standard Array, Custom Array and Roll** work when Point Buy is turned off.
- **Manual** accepts scores up to 30. A number outside the limits shows a warning and keeps the other scores. The Background increase still stops at 20.
- **Tab** and **Enter** go to the next ability.

### Epic Boon

- **New GM setting**, **Only for Eligible Characters**, on by default: only level 20 can receive a granted Epic Boon, as before. Turn it off to grant one at any level, after a warning.
- Only the level is waived. The other prerequisites and the protection against repeats still apply, and the Epic Boon of level 19 still comes with the Level Up.
- A character with an open Level Up finishes it before claiming an Epic Boon.

### Xamã and other classes with their own casting resource

- **Long Rest:** Character Keeper offers the change of prepared spells, on the same screen as Cleric and Druid. While **Manage Long Rest Spell Preparation with Character Keeper** is on, players make this change there and not on the sheet. The GM can still edit the sheet.
- **Level Up:** places of the prepared list may stay empty, as for a Cleric.
- **Short Rest:** Character Keeper offers a feature that gives something back at the end of the rest, such as *Recuperação Espiritual*, to use or to keep. The feature must have the native **End of Short Rest** activation. Phantyr 1.4.0 does not have it, so nothing changes there.
- **Spells that looked unavailable** (*Impacto Ressonante*, *Orbe Elemental*, *Rajada Caótica*, *Grilhões Planares*, *Sombras Caçadoras* and *Investida Implacável*) no longer ask for a spell slot. Existing characters receive this correction when they finish their next Level Up.

Requires Foundry VTT 14.367 or newer, D&D5e 6.0.0 to 6.1.999 and libWrapper 1.13.5.1 or newer.

## 0.13.1 — Spells on the right resource, and a notice between screens

This version moves the spells of a species or feat to the right resource, and shows when a window is working.

**Before you update:** back up your world. Finished characters are not changed by the update.

### Spells

- **Classes with their own casting resource**, such as the Xamã and its *Essência espiritual*: spells from a species, a Background or a feat now use that resource, with the other spells of the class. Before, they asked for spell slots that the character does not have. The free use of each spell stays.
- **Existing characters** receive this correction when they finish their next Level Up.
- A spell of a higher level than the resource reaches keeps asking for a spell slot until the class gets there. A character who later gains a class with spell slots uses the slots for these spells again.

### Creation and Level Up

- **A small notice with a progress bar** appears in the middle of the window while it goes to another screen. The window ignores other clicks until the next screen is ready.
- **Less waiting:** the window used to draw itself more than once on most of these changes. Now it draws once, when the next screen is ready.
- The browser console (F12) shows how long each change of screen took.

### Known limits

- Some spells of Phantyr 1.4.0 (*Impacto Ressonante*, *Orbe Elemental*, *Rajada Caótica*, *Grilhões Planares*, *Sombras Caçadoras* and *Investida Implacável*) have an option in their own data that asks for a spell slot. They can still look unavailable to combat automation. That correction belongs to Phantyr.

Requires Foundry VTT 14.367 or newer, D&D5e 6.0.0 to 6.1.999 and libWrapper 1.13.5.1 or newer.

## 0.13.0 — Creation and Level Up on one set of screens

Character creation and Level Up now happen entirely on Character Builder's own screens. This version gathers everything since 0.12.2-rc.1.

**Before you update:** back up your world. A character creation that is still open keeps its ability scores, Background, Species and Class, and asks for the other choices again. A Level Up that is still open should be started again with **Restart Class Selection**. Finished characters are not changed by the update.

### New screens

- **No more separate D&D5e windows.** Character Builder reads the choices from the books that you enabled and shows them on its own screens. D&D5e still applies every answer, so the sheet is a normal D&D5e character. Only a kind of choice that Character Builder does not know opens in the D&D5e window.
- **Character creation** has two new steps: **Origin Features**, for the choices of the Background and the Species, and **Class Features**, for the choices of the class. The Background bonus is assigned on the ability score screen.
- **Level Up** now goes through **Class, Class Progression, Class Features, Spells and Review**, and shows only the steps that the level has. Hit Points and the subclass are in Class Progression.
- **What an option asks opens right below it.** Agonizing Blast asks for its cantrip, Pact of the Tome for its cantrips and rituals, and Fey-Touched for its spell.
- **Your Invocations** lists the Eldritch Invocations that you have, with the cantrip that each one improves. **Change cantrip** uses the Invocation swap of the level.
- **Lists with icons**, a search when they are long, and the reason when an option is blocked. Spell lists can be filtered by level and by school.
- **One button per screen** opens the next step and says how many choices are left. Going back keeps what you marked.
- **Changing your mind in creation**: another Background, Species or Class no longer restarts everything. A message says what stays and what goes.

### Spells

- **Cleric, Druid and Wizard** prepare their spells in character creation and on Level Up. Every spellcasting class can fill all the free places of its list, also on older characters.
- **The same spell from two sources** is allowed, with a notice. Each copy keeps its own free use, such as Misty Step from Fey-Touched and from a lineage.
- **The spellcasting ability** of a lineage or feat is asked once and remembered on later levels.
- **Swaps** of cantrips, Fighting Styles, maneuvers, runes and Metamagic appear beside the choice that allows them. Cleric and Druid can swap one cantrip per level, and Magic Initiate one spell.
- **Paladin** replaces one prepared spell per Long Rest, as in the 2024 rules.
- **Spell slots**: new characters start with their slots full, and slots gained with a level are ready to use. Spent slots stay spent.
- **An Invocation that loses its cantrip** asks for a new one, on that level or on a later one.

### Other changes

- **Content of other books** is read by its structure, so a module with native D&D5e data does not need special support. The multiclass requirement comes from the class itself.
- **New GM setting**, **Prepared Spells by Class**, to choose when a class changes its prepared spells.
- **Weapons** enter the inventory one by one. Ammunition, supplies and thrown weapons that are not Light still stack.
- **Phantyr** support is experimental: the Xamã, its spell swaps, **Ancestralidade Compartilhada** and **Arquiconjurador** are part of creation and Level Up.
- The README is now a guide for Game Masters and players.

### Fixes

- Finishing a Level Up no longer takes back Hit Points, spell slots, coins or Experience Points that changed while it was open.
- Pandaren and other sources with a damage type unknown to D&D5e can finish character creation.
- College of Dance and a multiclass into Monk no longer stop because of *Unarmed Strike*.
- A Paladin who becomes a Death Knight loses Paladin's Smite and keeps Divine Smite as an ordinary spell. Characters that already converted are not changed.
- Druidic Warrior cantrips use Wisdom.
- Characters with features that cast a spell are no longer offered one spell less than their class allows.

### Known limits

- The place that Spell Mastery or Signature Spells frees in the prepared list is offered on the next Level Up or Long Rest.
- To finish level 20, a Wizard needs two level 3 spells in the spellbook for Signature Spells. They can be learned in the same Level Up.

Requires Foundry VTT 14.367 or newer, D&D5e 6.0.0 to 6.1.999 and libWrapper 1.13.5.1 or newer.

The entries from 0.12.3-rc.13 to 0.12.3-phantyr-rc.1 below are the test builds that led to this version, with more detail.

## 0.12.3-rc.13 — Each choice in the place that asks for it (test channel build)

### Choices beside their item

- **What an option asks opens below it**, in the screen where the option is chosen. Agonizing Blast, Repelling Blast and Eldritch Spear ask for the cantrip, Pact of the Tome for its cantrips and rituals, Lessons of the First Ones for the feat and what that feat asks, Blessed Warrior and Druidic Warrior for their cantrips, and feats such as Fey-Touched, Shadow-Touched and Ritual Caster for their spells. The rule reads the source, so options of other books follow it.
- **Spells** keeps only what the level itself gives: new cantrips and spells, preparation, swaps, and the spellcasting ability of a species.
- **Character creation** does the same. Pact of the Tome, and the features that add one cantrip to the Cleric and the Druid, ask for their spells in Class Features. The class list in Spell Selection then shows these spells as already chosen.
- A draft of character creation from an earlier build keeps these spells. When some were still missing, Class Features asks for them.

### Eldritch Invocations

- **Your Invocations**, at the top of Class Features in Level Up, shows what the character has and the cantrip that each Invocation improves, or what it gave.
- **Learn Now**: the target can be a cantrip that the character does not have yet, when the level gives a new one. It takes that place and comes marked in Spells.
- **Change cantrip** takes the same Invocation again for another cantrip. It is the one Invocation swap of the level.
- **An Invocation whose cantrip left** can receive another eligible cantrip on any later Warlock level without using the swap. This changes only the cantrip, never the Invocation. Without an eligible cantrip it stays without a target and does not stop the Level Up.

### Screens

- **Lists with icons**: every list of character creation and Level Up shows the icon of each option, a search when the list is long, and the reason when an option is blocked. The arrow keys, Enter and Escape work in it.
- **One button per stage** in character creation: **Continue to** the next stage saves and advances, and says how many choices are left. It replaces the pair Confirm and Continue on six screens. The warning before changing a finished stage is the same. Level Up uses the same words.
- **Character Keeper** did not change.

### Code

- One new file, `utils/icon-picker`. The browser field stays below the drawn list and keeps the value, so the rules read the form as before.
- QA note: automated tests use stand-ins and invented data. The screens were also clicked through outside Foundry, with the D&D5e 6.1.2 Advancement code and the installed Player's Handbook and Warcraft data: every subclass from level 2 to 20, the Invocation cases above, multiclass combinations, older drafts and characters exported from a real world. No live Foundry verification yet.

## 0.12.3-rc.12 — One spellcasting ability, separate weapons and clearer screens (test channel build)

### Rules

- **Spellcasting ability of a lineage**: a lineage that lets the player choose the ability of its spells asks once, in character creation, also when its data names the ability only for the spells of a later level (Wood Elf, and any source with the same structure). Level Up remembers the answer.
- If Level Up still has to ask, as with a character made before this build, the question is in **Spells** and names the spell. It was above the subclass, in Class Progression.
- A new spell whose data leaves the ability out uses the answer of its lineage or feature. The ability that the source gives always wins, and spells that were already on the sheet are not changed.
- **Weapons** enter the inventory one by one, from the shop and from the starting packages: two Daggers are two items. Thrown weapons that are not Light, such as Javelins, stay together, and so do ammunition and supplies. Containers of a starting package are also separate, as they already were in the shop. Prices and existing characters do not change. D&D5e has no property that says what stacks, so this rule reads the properties of the weapon.

### Screens

- **Fixed headers**: in Class Features, Spells and Character Keeper, the title, the counter and the search of a list stay at the top while the list scrolls. 0.12.3-rc.11 lost this. One rule covers every block, Pact of the Tome included.
- **Hit Points** has a block of its own across Class Progression, with the look of a step. The roll lock is the same.
- **Titles** of the Level Up blocks show the icon of the item that gives the choice, or of the class, with the text beside it.
- **Character Keeper**, visual only: headers touch the top, so nothing shows behind them, and the screen has a single scroll bar.

### Code

- The Level Up block titles are one template piece, and two small Level Up helpers are one file. No file was added.
- QA note: automated tests use stand-ins and invented data. The screens were also clicked through outside Foundry, with the D&D5e 6.1.2 Advancement code and the installed Player's Handbook and Warcraft data: every subclass from level 2 to 20, lineages with spells, multiclass combinations and characters exported from a real world. No live Foundry verification yet.

## 0.12.3-rc.11 — Fixes and the new Level Up screens (test channel build)

### Fixes

- **Learned spells**: the hidden copies that D&D5e keeps for features that cast a spell no longer count as learned, for all spellcasting classes. A character with one of them was offered one spell less than its class allows. They also left the **Replace** lists.
- **Learned spells that were off**: when a spell that a Bard, Sorcerer or Warlock learned is on the sheet but not ready, Level Up makes it ready again if the class still has a place. Review lists it under **Learned Spells Ready Again**.
- **Pact of the Tome and other Invocation swaps**: when the cantrip of Agonizing Blast, Repelling Blast or Eldritch Spear leaves with the swap, the field for the new target appears below it on the same Level Up. Without an eligible cantrip a notice appears and Review repeats it. The cantrips of a Tome taken at this level can be the target.
- **Fighting style cantrips**: the swap of **Blessed Warrior** and **Druidic Warrior** was offered only once. It now returns on every level.
- **College of Dance and a Monk multiclass** no longer stop with *Unarmed Strike cannot be applied safely*. Sheets start with a common Unarmed Strike, and the one of the class was refused as a repeated choice.

### New Level Up screens

- **Menu**: Class, Class Progression, **Class Features** inside it, **Spells** and Review. Only the steps that the level has are shown. This replaces Hit Points, Class Progression and Spells & Features.
- **Confirm opens the next step**, and its note names that step or says how many choices are left. Character creation does the same.
- **Class Progression** holds the Hit Points. The subclass has one screen: list, text, its choices, what it gives now and what comes later. The second review screen is gone.
- **Class Features** holds skills, masteries, fighting styles, maneuvers, runes, Eldritch Invocations, Metamagic, beast forms, the land of the Druid and the other swaps. **Spells** holds cantrips, spells, preparation, spell swaps and the spellcasting ability of what the level gave.
- **Going back** keeps what is marked on every screen.
- **Lessons of the First Ones** and other Invocations with their own choices ask for them on these screens. The D&D5e window no longer opens for them.
- **Spell filters** by level and by school, beside the search. They apply to each list.
- **Magic Initiate**: as its text allows, one spell of the feat can be replaced at every new level. The optional swap appears in Spells for every character with the feat.
- **Lineages**: the spellcasting ability is beside the lineage in character creation.
- **Circle of the Land**: the player chooses the first land. The land of the source used to come already selected.
- The beast forms are recorded in the same way as before, and the synchronization with DAS and Character Keeper did not change.
- A Level Up that was open in 0.12.3-rc.10 continues on the new screens.

### Documentation

- The README is now a guide: what is needed, the Game Master's part, the players' part, and a reference.
- QA note: automated tests use stand-ins and invented data. The new screens were also clicked through outside Foundry, with the D&D5e 6.1.2 Advancement code and the installed Player's Handbook and Warcraft data: every subclass from level 2 to 20, multiclass combinations and characters exported from a real world. No live Foundry verification yet.

## 0.12.3-rc.10 — Prepared spells on Level Up, and what the character already chose (test channel build)

- **Prepared spells on Level Up**: **Cleric**, **Druid** and **Wizard** now prepare their spells during Level Up, also when the class is taken as a multiclass, and the sheet is saved with them prepared. Paladin and Ranger already did. A Wizard first adds the two new spells to the book and then prepares from the book, with the new ones in it.
- **Free places**: a level offers every free place of the prepared list and not only the ones that the level adds, for all spellcasting classes. An older character with nothing prepared can fill the whole list on the next level. A character above the limit keeps every spell and gains no place. Always Prepared spells take no place.
- **Empty places**: Cleric, Druid, Wizard, Paladin and Ranger can leave places empty. Confirm says how many are left, with **Keep choosing** and **Continue anyway**. Bard, Sorcerer, Warlock, Eldritch Knight and Arcane Trickster learn their spells now, so all of them are required. Cantrips and the new spells of the Wizard's book are always required.
- **Spellcasting ability** is remembered. Feats and features that give more spells on later levels, such as Ritual Caster and Arcane Warrior, no longer ask for it again, and neither do the lineages of Elf, Tiefling and others at levels 3 and 5. Fey-Touched, Shadow-Touched, Telekinetic and Telepathic use the ability that the feat increases. 0.12.3-rc.9 announced this, and it did not work with real D&D5e data.
- **Agonizing Blast, Repelling Blast and Eldritch Spear**: Confirm Spells opens as soon as the new target is chosen. It used to stay locked until something else on the screen changed.
- **Badges**: these Invocations show one badge, **Target**, with the cantrip that they improve now, or **Missing Target**. The badge with the first target is gone. **Pact of the Tome** has one badge with its current spells, and the choices of a feat no longer repeat on each level. Older characters are shown the right way without a new Level Up.
- **Repelling Blast** accepts Green-Flame Blade and other cantrips whose text asks for an attack with a weapon.
- **Origin feats that require a species**, such as Arathi Heritage and Child of the Sea, can come from the Background when the chosen species allows them. If the species changes, the choice opens again.
- **Confirm Features** has the same width as the other Confirm buttons.
- Known limit: the place that **Spell Mastery** or **Signature Spells** frees when it takes a prepared spell is offered on the next Level Up or Long Rest.
- The new Level Up menu and screens are not in this build.
- QA note: automated tests use stand-ins and invented data. The real screens were also clicked through outside Foundry, with the D&D5e 6.1.2 Advancement code and the installed Player's Handbook and Warcraft data: every class from level 2 to 20, eight multiclass combinations and characters exported from a real world. No live Foundry verification yet.

## 0.12.3-rc.9 — Spell origins, cantrip swaps and Class Progression (test channel build)

- **Already known**: a cantrip or spell from another source can be chosen again, in creation and Level Up, with a notice that names the origin. The two copies stay apart, so **Fey-Touched** keeps the free use of Misty Step when the class or subclass also gives the spell. Only the same source refuses a repeated spell. Two classes can prepare the same spell, each with its own ability.
- **Swap Cantrips**: every optional cantrip swap of a level is in one section, one row per reason (Bard, Eldritch Knight, Void Warrior and others). The swaps of **Blessed Warrior** and **Druidic Warrior**, which had disappeared, are back.
- **Druidic Warrior** cantrips use Wisdom, as its text says. The data of the book gives Charisma. An existing character is corrected on its next Level Up.
- **Spellcasting ability** is asked once per feat, and not at all when the text ties it to the ability that the feat increases: Fey-Touched, Shadow-Touched, Telekinetic, Telepathic, Ritual Caster and others with the same wording.
- **Agonizing Blast, Repelling Blast and Eldritch Spear**: swapping the cantrip that they improve shows a field for the new target below the swap, in place of the old warning window. The incoming cantrip counts. Without an eligible cantrip a notice appears, and the field returns on later Warlock levels, also for characters that already lost their target.
- **Death Knight**: a Paladin who converts loses Paladin's Smite and its free cast. Divine Smite becomes an ordinary class spell and stays prepared only if it already was and its place is still open. Characters that already converted are not changed.
- **Class Progression** fits the window, and only the list and the text scroll. Each ability score has its own cell, the choices of a feat stay beside it, and the subclass review has its summary across the full width. The class selection screen scrolls the same way.
- **Lists with a level requirement**, such as Eldritch Invocations, come by level and then by name.
- Correction to the 0.12.3-rc.8 notes: an Invocation with its own choices, such as *Lessons of the First Ones*, still opens the D&D5e window on Level Up.
- QA note: automated tests use stand-ins and invented data. The real screens were also clicked through outside Foundry with the D&D5e 6.1.2 Advancement code and the installed Player's Handbook and Warcraft data, and the results compared with 0.12.3-rc.8. The native enchantment of a new Invocation target could not be checked there. No live Foundry verification yet.

## 0.12.3-rc.8 — Level Up in one layout (test channel build)

Level Up no longer opens native Advancement windows. Character Builder reads the choices of the level from the enabled sources and shows them on its own screens, and D&D5e applies the answers to the draft. The character still changes only in the final commit.

- **Class Progression**: choose the subclass, the Warcraft identity (Death Knight, Evoker, Shaman), the feat or the ability scores, and Pet Specialization or Roving for a Beast Master. The options are on the left and their text on the right. The screen also lists what the level gives.
- **Spells & Features**: skills, Expertise, tools, languages, masteries, fighting styles, feat spells and the other choices come first, in collapsible groups. Spells, invocations, Metamagic and swaps follow as before.
- **No repeated options**: what the character already has is marked and refused, also in Magical Discoveries, Mystic Arcanum and Always Prepared spells. An option that its source marks as repeatable stays open.
- **Going back**: *Back to Class Progression* and *Change Features* keep the Hit Die and the answers.
- **Cantrip swap**: **Cleric** and **Druid** can replace one cantrip on each new level, as their text says. The other classes already could.
- **Metamagic**: options of other enabled books join the list of the Sorcerer.
- **Multiclass**: the required ability comes from the class itself. A class that the old table did not know now has its requirement checked, such as Wisdom 13 for the **Xamã**. Nothing changes when *Enforce Multiclass Requirements* is off.
- **Prepared spells**: whether a class receives its whole list, and when it swaps, is read from its own text. New setting **Prepared Spells by Class** lets the GM choose another rule per class. The Xamã keeps the rules of its module.
- **Spell slots**: slots gained with a level enter ready to use, and spent slots stay spent. New characters start with all their slots.
- Fix the final commit taking back Hit Points, spell slots, coins and Experience Points that had changed on the sheet while the Level Up was open.
- A kind of choice that Character Builder does not know still opens in the D&D5e window, and only that one.
- A Level Up that was already open in an earlier version should be restarted with *Restart Class Selection*.
- QA note: automated tests use stand-ins and invented data. The real screens were also clicked through outside Foundry with the D&D5e 6.1.2 Advancement code and the installed Player's Handbook and Warcraft data, and the results compared with 0.12.3-rc.7. No live Foundry verification yet.

## 0.12.3-rc.7 — Fix Confirm in Origin Features (test channel build)

Corrections to 0.12.3-rc.6 only. Screens, rules and Level Up are unchanged.

- Fix **Confirm** in Origin Features stopping with *Cannot add property parent, object is not extensible*. It happened when another module had put a condition on the draft: DAS marks the draft Unconscious and Prone, because a character without a class has 0 Hit Points. The same error could also stop Confirm in Class Features and a change of Background, Species or Class.
- Conditions on the draft are no longer stored with its stages. The finished character never receives them.
- Read the choices of a source without starting the D&D5e save. The console no longer shows *AdvancementManager completion was prevented* after each choice.
- A draft stopped by this error can be opened and confirmed again.
- QA note: the error was reproduced and corrected outside Foundry, with the D&D5e 6.1.2 Advancement code and a stand-in for the conditions that the other module adds. No live Foundry verification yet.

## 0.12.3-rc.6 — Character Creation in one layout (test channel build)

Character Creation no longer opens native Advancement windows. Character Builder reads the choices from the native data of the enabled sources, shows them in its own screens, and D&D5e applies the answers to the draft on **Confirm**. Level Up is unchanged.

- **Side bar**: two new stages. **Origin Features** sits inside Species, and **Class Features** inside Class.
- **Ability Scores & Background**: assign the Background bonus with + and − next to each eligible Ability. Tiles show what the Background gives.
- **Species** and **Class**: only select and confirm. Their choices come in the next stage. Warcraft identities stay inside their base class.
- **Origin Features**: choices of the Background on the left and of the Species on the right, in collapsible groups with drop-down lists. **Ancestralidade Compartilhada** moved here from Species.
- **Class Features**: level 1 choices of the class on the left, and what the class gives on the right.
- **Spell Selection**: three cards explain which spells go to the sheet, how many start prepared, and when they change. **Cleric**, **Druid** and **Wizard** now choose their prepared spells as the other classes do. If the class data does not state its preparation rule, a notice says which default is used.
- **Going back**: changing the Background, Species or Class no longer restarts creation. A message lists what stays and what goes, and everything that is still valid returns by itself.
- **Browse only** stages show their choices before the previous stages are complete, without saving anything.
- Fix **Finish Character** for sources that grant a damage type unknown to D&D5e. Pandaren could not be completed because of *Bouncy*.
- Fix the page header covering the first lines of each creation screen.
- Drafts from earlier versions keep ability scores, Background, Species and Class. Their other choices are asked again.
- QA note: automated tests use stand-ins and invented data. The real screens were also clicked through outside Foundry with the D&D5e 6.1.2 Advancement code and the installed Player's Handbook and Warcraft data. No live Foundry verification yet.

## 0.12.3-rc.5 — Optional swaps in one screen (test channel build)

- Show the optional swaps of **Fighting Style**, **maneuvers**, Ebon Blade **runes**, Alquimista das Sombras **mixtures** and Void Warrior cantrips in Spells & Features during Level Up, next to the Xamã swaps of rc.4. Blank swaps change nothing, and none of them opens a native page.
- When one of these choices also gives new options at a level, such as maneuvers at Fighter 3, 7, 10 and 15 or mixtures at Rogue 3 and 13, choose them in the same screen.
- Recognize them by their data, as in rc.4: a class or subclass choice with a swap on later levels, whose options come from a closed list, from a feature category or from a spell list. Open lists show the documents of the enabled sources. D&D5e's own Advancement still applies the answer to the draft. Invocations, Metamagic, Mystic Arcanum and the other existing screens keep their own flow.
- Show what each side of a swap does, and keep options with an unmet prerequisite visible with the reason. The level that superior mixtures require is read from the installed Phantyr code.
- Say next to a half-filled swap what is missing. This covers every optional swap of the step, including spells, cantrips, Metamagic and invocations.
- **Paladin** now follows the 2024 Player's Handbook: one prepared spell can be replaced per Long Rest, as for the Ranger. Character Builder therefore asks for the prepared spells at creation and for the new ones on Level Up.
- Paladins and Rangers with open places in their prepared list can fill them at a Long Rest, still replacing at most one spell. A prepared spell that becomes Always Prepared on Level Up gives its place back.
- QA note: automated tests use stand-ins and invented data, and the screen was checked in a browser outside Foundry. No live Foundry verification yet.

## 0.12.3-rc.4 — Optional spell swaps inside Character Builder (test channel build)

- Show the Xamã's class cantrips, **Legado ancestral** spells and their optional swaps in Spells & Features during Level Up. Each swap states its reason, and leaving it blank keeps the current spells. These choices no longer open a native page per level.
- Recognize such choices by their data: a class spell choice with a closed list and a swap on later levels. Other choices stay where they were. D&D5e's own Advancement still applies the answer to the draft, so the Items and the history are the native ones.
- Offer one **Legado ancestral** swap per class level. Phantyr's text allows one, but its data opens one per Legado feature.
- Offer the extra prepared spells of **Arquiconjurador** when the feat is taken, and again when the proficiency bonus increases on a level of that class.
- Find a listed spell by its document ID when the enabled book uses another identifier. Acid Arrow and Freezing Sphere were missing from the Xamã list because the Player's Handbook renames them.
- QA note: automated tests use stand-ins and invented data. No live Foundry verification yet.

## 0.12.3-rc.3 — Phantyr feat choices inside Character Builder (test channel build)

- Choose the trait and extra skill of **Ancestralidade Compartilhada** in Spells & Features, or in the Species step during creation. Phantyr's own window compared the whole sheet while Character Builder was saving the draft, and always stopped with an error.
- Choose the class of **Arquiconjurador** in Spells & Features.
- Write both choices to the draft and carry them through the protected commit. The real character receives nothing before it, and Phantyr's window opens on neither.
- Read the trait list and data from the installed Phantyr files, and apply them through native D&D5e Advancement. If those files change shape, stop with a message.
- Clear the species prerequisite on the character's own copy of a shared trait. The Player's Handbook ties some traits to their original species, which would remove the choice.
- Block Level Up and creation while either choice is pending, including on characters that already had the feat unfinished.
- QA note: automated tests use stand-ins and invented data. No live Foundry verification yet.

## 0.12.3-rc.2 — Test channel build

- Same module behavior as 0.12.3-phantyr-rc.1, described below. Only version text changed.
- Add automated tests and a packaging tool to the repository. Neither is part of the installable package.

## 0.12.3-phantyr-rc.1 — Experimental native custom spellcasting compatibility

- Extend registered non-slot spell progressions using the method's D&D5e `getAvailableLevels(actor)` instead of requiring fabricated spell slots.
- Preserve the registered casting method (e.g. `phantyr-xama`) when CB grants class-list spells at creation and Level Up.
- Recognize additional registered prepared-list classes from native `prepares` and the Class preparation formula; select their initial prepared spells and newly available preparation capacity during progression.
- Respect class native ItemChoice for cantrips, rather than duplicating its non-standard ScaleValue.
- Extend the optional numeric Prepared Spell Limit integrity check to registered full-list preparers.
- Preserve v0.12.2-rc.1 fixes for Blessed Warrior and Weapon Mastery cards. No changes to Phantyr sources, to safety backup/recovery, or to casting resource consumption.
- QA note: isolated tests passed. No live Foundry verification for this RC; Character Keeper custom-class rest cadence and Ancestralidade Compartilhada require separate verification.

## 0.12.2-rc.1 — Blessed Warrior & Weapon Mastery cards (LOCAL QA HOTFIX)

- Accept official, explicitly pooled ItemChoice feat features whose broad feature category differs from the generic restriction, such as the Paladin's **Blessed Warrior** (`class` instead of `feat`). The selected document must match a source UUID actually listed in the Advancement pool. Keep document type, subtype, receipt/provenance, closed-pool membership, spell restrictions and other validations intact; non-pooled exceptions are not allowed.
- Restore the native checkbox–icon–label geometry when selected **Weapon Mastery** cards are reconstructed. Keep long names readable and selected cards clickable for the original native removal action. No changes to native mastery choices, filtering, advancement data or combat rules.
- Focused local validation: 14 eligibility cases, an ItemChoice transaction-gate check, Chromium checks for 0/1/2 selected Masteries and native removal, and full JavaScript syntax/package checks. **A real Foundry 14.371 / D&D5e 6.1.2 GM-player Level Up run is still required.**
- Derived exclusively from v0.12.1. No changes to Safety Backup, Sheet Integrity, Attunement, Rest, or other queued features. This is a manual-test candidate; no GitHub publication or Stable promotion has been performed.

## 0.12.1 — Level Up, creation and native choices

- Accept native start metadata on newly applied enchantments with an unset start. Preserve explicit timing and validate mechanical fields. Handle empty trailing Darsh class bar cells during rollback and identify unresolved differences.
- Respect the mandatory level 13 Ranger grant for Relentless Hunter in the affected PHB and SRD data. Keep optional prerequisites and other progressions protected.
- Restart confirmed structural creation choices with a fresh draft, preserving rolls and used attempts. Revalidate open equipment choices by category and source on resume, confirmation and completion. Display package currency once.
- Bind Agonizing Blast, Repelling Blast and Eldritch Spear to eligible Warlock cantrips using native enchantments. Remove Magical Cunning from Short Rest. Respect manual bindings.
- Support the SRD and PHB Draconic Sorcery references for Warcraft Evoker. Keep Warcraft familiar riders Fiend-only and use the Pact action cost.
- Expand GM fixes for summons and invocation bindings, flag missing invocations for review and protect undo.
- Preserve advancement scroll positions, add Weapon Mastery search and filters, and preview class spell levels, shared slots and Pact Magic.

## 0.12.0 — Native advancements and Warcraft compatibility

### Character creation and Level Up

- Display required counts and progress for native options. Fixed grants stay separate from elective proficiencies. Keep the native hint and the manager's step indicator.
- Offer searchable source-aware choices, skill and size cards, and reversible Ability Scores and Feats tabs. Keep native selection, removal, prerequisite checks and the Compendium Browser fallback.
- Filter feats by individual compendium, category and ability increase before selecting the preferred copy. Preserve named choices and closed pools, including the Custom Background Origin Feat.
- Keep the multiclass list and preview in separate scrolling panes. Preserve list position when switching Warcraft identities and retain the Hit Die lock.

### Warcraft sources

- Share ordinary spell lists across base classes and Warcraft identities. Restrict the three Hero Class lists to their qualifying progressions and preserve species and feature grants.
- Resolve three missing Wizard entries and seven missing Cleric entries from enabled sources. Respect native entries and spell limits. Enforce the missing level 4 minimum for Hot Streak and Fingers of Frost.
- Apply the source's Undead Steed option to the Death Knight's granted Find Steed. Share the existing free use with the regular casting option. Leave other Paladins and source documents unchanged.

### Character data

- Rebind draft references in structured effect origins during creation and Level Up. Verify the resulting documents and preserve external origins and historical snapshots.
- Record the original character and Warlock levels for invocations. Use the source choice and transaction history when identifying older records.
- Add the active GM's Fixes & Migrations menu with a read-only scan, selective repair, verification and one guarded undo point per affected character.

## 0.12.0-rc.3 — Native advancement choices (local test build)

- Query non-overlapping compendium index fields for Human Versatile, Eldritch Invocations and class feats. Resolve matching documents in batches, recheck prerequisites and keep the native Browser available if a query fails.
- Apply Source Priority to eligible identifiers before building the cards. Subclasses also use the parent class. Show the source on each additional card and retain native selection and removal controls.
- Keep inline search separate from form submission. Ignore late results after navigation and avoid repeated queries during layout updates.
- Reverse the previous ASI or Feat choice before changing modes. Require a completed choice on the interactive two-tab step and respect the GM's options.
- Display native skill, tool, language and size choices as cards. Keep language groups and icons, fixed grants and native removal actions. Retain the original picker if cards cannot be built.
- Apply the matching Browser style only when a Character Builder advancement opens it. Preserve native filters and selection limits.
- Align the manifest and runtime version. Declare Foundry 14 as verified and retain the previous minimum version. Install manually in a test world. Live Foundry validation is pending.

## 0.12.0-rc.2 — Native Advancement Candidate Grid & RC1 Corrections (LOCAL TEST RC)

- RC2 built directly on 0.12.0-rc.1 for local Foundry QA only; production v0.11.0 is unchanged and no GitHub publication or Latest promotion is performed.
- Open native ItemChoice selections such as Eldritch Invocations and Human Versatile, Subclass selection and eligible Feats now have an inline searchable candidate grid using the CB two-target Aim Assist card geometry. Left square selection uses the original Advancement's apply/reverse methods; right area opens Item details. Results are loaded through the native D&D5e CompendiumBrowser.fetch API, use enabled Content Sources, class/type/subtype/level restrictions, native prerequisites and existing CB checks. The normal Browser remains accessible as the safe fallback for unsupported or unusual sources.
- The Ability Score Improvement / Feats tabs now switch the underlying native Advancement mode, not merely CSS visibility. Native Feat options exclude the generic ASI document, which the CB already rejects. The currently selected tab is retained through the flow's render.
- Trait selections whose native input is a simple select gain optional compact controls using the native option list and change event. Other TraitFlow controls and all automatic or already managed CB advancements remain unchanged.
- Skip is offered only for a completely optional native ItemGrant containing no active selected grants and no mandatory spell ability; incomplete ItemChoice, ASI and Subclass stages do not receive Skip. Native validation remains authoritative.
- Relabel native navigation idempotently to remove repeated Continue/Confirm Choice, and match the visible (non-automatic) native step count.
- Avoid competing Agonizing Blast hook timers on temporary Creation/Level Up drafts; the explicitly awaited reconciliations continue at transaction checkpoints. Check that a target enchantment Effect exists in its live embedded collection before a server update; detached in-memory drafts use updateSource rather than a stale server ID. The native enchantment mechanics, Eldritch Blast and Invocation effects are unchanged.
- Test scope: syntax validation of all JavaScript files, package integrity and browser-based mocked native choice, subclass and ASI/Feat interaction tests. This RC has NOT yet been validated in a real Foundry world. Test with Foundry V14 and D&D5e 6.1.2 before any stable promotion.

## 0.12.0-rc.1 — Native Advancement Skin (LOCAL TEST RC)

- Release Candidate built from approved 0.11.0; not a production release. No GitHub publication, release tag, or Latest promotion is part of this package.
- Character Builder-owned D&D5e AdvancementManager windows receive a presentation-only scoped skin. Native flow and form handlers, class/subclass/Feat/Item choice models, completion validation and transaction safeguards remain authoritative.
- Interactive ItemChoice and optional ItemGrant rows display as responsive two-target cards: the left 43px checkbox/radio area selects; the right name/icon area opens native document details. Only eligible native interactions are shown; no new windows are created for automatic advancements.
- A name search appears for longer native ItemChoice lists. Hidden selections keep their native values and selected state.
- Ability Score Improvement offers a single window with Ability Scores and Feats tabs when native ASI/Feat alternatives exist; it reuses the native ASI checkbox, native score controls and native Feat browser filtered by D&D5e Content Sources, followed by CB source/eligibility verification.
- Native Next/Complete are visually relabeled Continue/Confirm Choice without replacing their event handlers. A Skip control is exposed only for a provably all-optional, entirely unchecked ItemGrant; it clicks the original native navigation button and cannot override the existing readiness gate.
- Remove the redundant rolled-score reassignment help line; score rules, rolls and slot assignment are unchanged.
- Move Portent and Greater Portent to Configure Assistance Rules. When DAS is active, its existing Long Rest automation takes ownership automatically; otherwise the GM's per-rule preference controls the Character Keeper fallback. Prior GM preferences for other rules remain untouched. Do not create a global Keeper checkbox. Ignore staged Keeper Portent operations while delegated, without overriding DAS results.
- Targeted source inspection and syntax/browser smoke checks performed; actual Foundry V14 / D&D5e 6.1.x GM-player integration QA is required. No changes to nutrition, rest food consumption, Shop, spell acquisition, Wild Shape mechanics, or owned items.

## 0.11.0 — Starting Equipment Shop & Level Up Search

- Limit the optional Starting Equipment Shop to 179 mundane equipment entries verified against the 2024 Player’s Handbook 3.0.0 and SRD 5.2 in D&D5e 6.1.2. Resolve each type and identifier from the enabled, visible PHB Equipment pack first, then SRD 5.2. Keep global Source Priority, authored Class and Background packages and mandatory grants unchanged.
- Filter out embedded pack contents, magic gear, blueprints and noncommercial entries. Separate backpacks from adventuring packs and categorize tools, ammunition and spellcasting foci by identifier. Show the active category path and explain how to continue with an empty shop.
- Use the selected item’s price for foci and deliver source quantities for ammunition and iron spikes. Keep the existing copper budget and independent container creation. Retain earlier checkout receipts and flag stale offers for review before a new order. Check the resolved document again before delivery.
- Add independent name searches to Level Up cantrips, spells, Savant, automatic spell access, feature spells, spell targets and Known Wild Shape Forms. Hide empty groups, show matches inside collapsed spell levels and restore prior expansion when cleared. Hidden choices keep their selections, counts and restrictions.
- Compact the Rolled Sets panel with CSS. Keep the six dropdowns, Point Buy, roll limits, dice and assignment logic unchanged. Allow longer option names and source labels to wrap in the affected lists.
- Target Foundry VTT 14.371 and D&D5e 6.1.2. Checked the supplied compendiums, D&D5e item creation routine, simulated transactions, previous regression suite and rendered templates in Chromium. Live GM and player testing is still pending. Manifest verification versions are unchanged.

## 0.10.6a — Source Priority & Wild Shape Polish

- Keep the native D&D5e Content Sources activation policy. Source Priority now lists one draggable row per enabled book/package (separate SRD 5.1 and 5.2 groups; World Compendiums share a source). Coalesce saved 0.10.6 pack priorities by first occurrence, preserve disabled source positions, append new sources, and never overwrite native activation. Catalog signatures track both enabled packs and group order.
- Use source/package labels consistently for CB selection groups and previews. Retain individual compendium provenance internally. Keep all indexed candidates and resolve equivalent eligible documents only after context restrictions; preserve exact mandatory grants and explicit native pools. Primary class spell lists, origin feats, starting equipment restrictions and subtype pools use eligible candidates before consolidation.
- Add source-scoped canonical subclass browsing aliases verified against SRD 5.1 and PHB 2024/SRD 5.2: Circle of the Land, College of Lore, Oath of Devotion, Path of the Berserker, Draconic Bloodline/Sorcery, Way/Warrior of the Open Hand, The Fiend/Fiend Patron and School of Evocation/Evoker. A narrow Tasha's Circle of Stars compatibility rule uses the observed source, parent class and exact displayed names; the Tasha's pack itself was not available for inspection. Never rewrite source identifiers, UUIDs, advancement records or existing characters.
- Resolve Wild Shape source priority before sorting by numeric CR and name. Show fractional CR and real source labels in Level Up, Keeper and native known-form selection. Level Up uses CR headings and per-form sources to preserve alphabetical ordering across sources.
- With DAS inactive, an ordinary Wild Shape use redirects before consumption to the single acquired resource-linked Circle Forms activity when available. The original activity is retained for ambiguous/malformed sources or explicit configured use. DAS-active environments do not redirect; use the official Circle Forms activity directly. No changes to the source profiles, transformation settings, Wild Shape uses or DAS synchronization.
- Remove the Advancement Policy panel and administrative source list from Character Keeper. Keep Ability Scores redesign and the native Advancement skin/future lateral filters out of this patch.
- Target Foundry 14.371 / D&D5e 6.1.2. Previous manifest verified versions retained. Automated regression and source-data tests passed; actual Foundry GUI, no-DAS redirect/consumption, Tasha's installed source and DDB-Importer reporter environment still require live QA.

## 0.10.6 — Unified Content Sources & Advancement Integrity

- Issue #11: use the native D&D5e Content Sources menu and availability policy for Item and Actor compendiums. Keep independent per-compendium preference order; drag to reorder enabled packs, retain disabled positions, append new packs. Migrate prior priority without writing native settings.
- Consolidate eligible Items by type and identifier; do not infer equivalence solely from names or change existing committed Items. Scope the Compendium Browser priority filter and native closed-pool presentation to active CB Advancement sessions. Preserve authored pool definitions, mandatory linked grants and native receipts; reject disabled elective selections instead of silently changing their UUID.
- Recognize verified native cantrip acquisitions matching an additive feature entitlement or class scale. Prevent duplicate elective cantrip identifiers in creation and Level Up while preserving independent class casting. Ambiguous or incomplete matching receipts require review. Mandatory grants are protected; existing authorized cantrip replacement remains available when applicable.
- Validate native ItemChoice receipts against explicit pools and declared type, level, school, list and subtype restrictions. Flag invalid and duplicate selections in the shared transactional completion checks; compare Level Up issues against the live Actor baseline so unrelated old defects are not automatically rewritten.
- Preserve prior contextual Eldritch Knight and Moon Druid Wild Shape handling. Standalone Character Validator was retired in 0.9.942 and is not reintroduced; source diagnosis/normalization and native interface theming/embedding remain separate future work.
- QA: 23 directed executable assertions/scenarios passed against module services and mocked Foundry APIs, including official source configurations, previous reporter Actor receipts, native browser fetch and eligibility at CR 1. All module scripts passed Node syntax checks; package integrity checked. Live Foundry 14.371 / D&D5e 6.1.2 GM/player testing, current reporter JSONs, native dialog drag/drop and multi-client source configuration remain pending. Manifest verified versions retained.

## 0.10.5 — Source Interpretation & Data Integrity

- Reconcile a structurally matching one-time subclass cantrip ScaleValue and native Spellcasting Feature ItemChoice by grant provenance, acquisition level, quantity, list and ability. The contextual matcher is independent of importer/package and specific subclass names. Preserve the existing legacy managed handlers. Use native bucket 0 for initial acquisition, preserve the ledger when replacing its member, and leave later scale growth outside the one-time choice. Credit a verified already-completed native choice rather than prompt twice. Do not silently suppress unproven or independent choices or remove existing excess spells.
- Discover NPC Actor compendiums, including world and Actor-only sources. Reuse source activity and pack membership policy for Items and Beast discovery, preserving enabled source priority and legacy Item-only package settings.
- Share Wild Shape eligibility across Level Up, Keeper replacement and tracked transformation selection. Use acquired resource-linked transformation profiles, native deterministic CR evaluation, explicit subclass CR scale, movement/type/size and level bounds. Keep base form-count scales and per-activity native transformation restrictions. Preserve legacy fallback when no profiles exist. No changes to DAS or transformation effects/consumption.
- Add GM-only Character Data Normalizer report and selected, revalidated repair of narrowly proven residual self-linked safety markers, missing/self draft links, and empty expired rest sessions. Protect active/uncertain transactions, locked Hit Dice, actual backups and other module metadata. Reject temporary Actor self-reuse and deletion; preserve recovery archives.
- QA: directed Node tests using supplied PHB and DDB-Importer actor/item exports and mocked Foundry APIs; syntax and package integrity verification. Target Foundry 14.371 / D&D5e 6.1.2. Full live Foundry Level Up, Character Keeper, DAS and multi-client regression tests remain pending. Previous verified manifest versions retained. Validator and Migrator remain unchanged.

## 0.10.4 — Global Rest & Standalone Compatibility Fix

- Global Short and Long Rest replace unused authorizations of either type and discard unexecuted Keeper sessions in a single Actor flag update. Fresh grants use a new authorization ID; stale Keeper windows and expired native request messages cannot reuse the previous grant. No rollback of completed recovery or applied choices.
- Keep execution journals, interrupted/native-completed sessions and transaction locks intact. Skip protected Actors with a GM warning rather than blocking all other characters. Preserve the global event journal and one-time calendar advance; individual grants retain existing behavior.
- Guard staged selection/confirmation and native execution against stale sessions. Protect the pre-native resource preparation stage from replacement. Live multi-client race/crash testing remains required.
- Remove the inactive DAS flag-scope access from rest eligibility. Read persisted transformation markers without calling another package's flag API; only send DAS-native-only Activity flags when the automation engine is operational. DAS state tolerates unavailable APIs. Remove runtime source-reviewed version list; versions are informational only, and delegation policies remain tier-based.
- README is a user guide, not release notes. Document global rest replacement, protected sessions, setup, survival and DAS interoperability including the remaining external Weapon Mastery/Wild Shape editing limitations. Keep the full cumulative CHANGELOG and supplemental manual.
- Target environment: Foundry 14.371 / D&D5e 6.1.2. Live QA pending for this patch; previous verified manifest versions retained. No changes to Wild Shape selection, progression, survival rules or external modules.

## 0.10.3 — Native Consumable Compatibility Fix

- Use D&D5e's derived `requiresSpellSlot` and native effective consumption cost rather than the serialized Spell Slot default. This permits normal Heal consumables such as Goodberry's Magical Berries without an item-specific exception.
- Resolve deterministic one-serving costs with the native consumption target resolver at base scaling. Ignore genuinely zero-cost targets, retain safeguards against additional resource consumption and ambiguous or unsupported automatic use, and show specific incompatibility reasons in the explorer.
- Preserve the v0.10.2 Explorer layout, selection, optional separate servings, partial or empty rest confirmation, native healing/effect pipeline, Item Creator ownership, and per-serving replay journal. No changes to Crafting Core, Wild Shape, DAS compatibility services or rest execution.
- QA: three exported Item fixtures (Magical Berries, Fresh Cane Juice, Messenger's Bread), directed Node mock tests and syntax/package validation. Target Foundry 14.371 / D&D5e 6.1.2, using supplied DAS Core 0.303.0 source. Live Foundry, multiplayer and Item Creator runtime QA remain pending; previous verified manifest versions retained.

## 0.10.2 — Survival Supplies Explorer & Consumption Fix

- Replace the looping missing-supplies confirmation with an explicit, selection-bound Keeper confirmation; allow empty and partial selections, and notify if the native rest does not complete.
- Separate the compact Food & Drinks summary from an independent searchable inventory explorer. Show all visible identified Food consumables with reasons for unsupported use, quantities, native properties, and benefits. Allow additional voluntary servings and repeated servings from the same stack.
- Add optional Require Separate Food and Drink Servings (off by default). Count dual-purpose servings once by default; preserve GM-provided supplies and independently enabled needs.
- Support unambiguous self-use Heal and Utility activities with native one-use consumption; preserve linked native effects and delegate Item Creator blueprint handling to its active runtime through the native use hooks. Journal each serving individually to prevent replay. Do not duplicate source stacking policy.
- Fix Keeper busy-state restoration so previously disabled controls remain disabled. Preserve all Wild Shape, DAS compatibility, progression and global-rest services. Target Foundry 14.371 / D&D5e 6.1.2; live QA of the Item Creator runtime and native food effects remains pending. Previous verified manifest versions retained.

## 0.10.1 — Rest Execution Fix & Character Keeper UX Polish

- Native D&D5e rest execution uses a real ChatMessage request only where required by the native permission gate, instead of a boolean. Keep native chat results and the authoritative GM grant, with no additional World Time advance. Preserve native request document identity.
- Preserve an uncertain rest session when closing Keeper; disable replay/discard, expose active-GM acknowledgement of already completed native recovery or administrative resolution without replay, and consume the original grant when resolving. Do not infer completion after an exception.
- Move Food & Drinks into the existing Keeper action navigation; persist and confirm supplies, distinguish GM-provided supplies, fix missing-supplies confirmation and route Review Supplies to the dedicated action.
- Expand GM Survival Status editing with independent day/level resets and a projected total. Preserve unrelated Exhaustion and native condition handling.
- No changes to Wild Shape rules, lifecycle, Known Forms synchronization, DAS ownership, progression or global-rest UI. Target Foundry 14.371 / D&D5e 6.1.2; live QA pending. Previous manifest verified versions retained.

## 0.10.0 — DAS Interoperability & Character Keeper 2.0 (rebuilt test build)

- Rebuild from 0.9.943; restore the original Character Builder Tool markup and progression controls. Independent global-rest windows, eligible PCs without player owners, native NPC rest access, human-readable durations and hours in Long Rest settings.
- Apply the agreed Full Automation ownership for Mage Armor, Wild Shape restoration, ammunition, summons, companion and steed. Disable delegated folders while preserving preferences; retain Summon Profile Level Guard, isolated fresh HP reconciliation and Beacon healing propagation. Keep approved known-form synchronization intact. Non-Wild Shape cleanup remains separate.
- Add Survival Status in the existing 3-by-2 character sheet grid; green/yellow/red, owner read-only access, GM correction and condition-based Exhaustion updates with a journaled endpoint. Keep prior verified manifest versions until live QA.

- **DAS compatibility correction (unpublished 0.10.0):** remove the exact-version execution gate. Display the installed version and a non-blocking warning for versions not yet source-reviewed; 0.302.0 and 0.303.0 are source-reviewed, not live-certified. Delegated rules remain owned by DAS across version updates. Show inactive CB checkboxes for delegated rows, preserve saved GM preferences, and retain the delegated count when editing rules or returning to Settings.
- Add operational DAS detection, tier-based rule delegation and independent Hex/Hunter's Mark preferences; preserve uncovered CB assistance, warn about Weapon Mastery selection conflicts, synchronize committed Wild Shape forms, and delegate summon lifecycle in Full with fresh HP reconciliation.
- Add global rest events, individual GM grants, native calendar validation, configurable duration/start of day, one world-time advance, and managed native execution without per-character clock advance. Respect calendar/manual daily recovery; preserve pending grants on calendar changes.
- Add opt-in nutrition/hydration, inventory selection, GM-provided supplies, calendar-day deprivation ledger and native Exhaustion integration. Supported self-use food Activities run after rest and Keeper choices; uncertain execution is locked rather than automatically repeated.
- Preserve the original Builder and Level Up functionality, independent CB assistance, existing homebrew settings, and the legacy unrestricted Rest Recovery adapter. Character Migrator and standalone Validator remain out of scope.
- QA: Node syntax, directed mock tests and package integrity; live Foundry QA pending. Content-specific DAS coverage, native food effects, external Exhaustion attribution, multi-client concurrency and administrative repair of uncertain sessions require further validation. This is an installable test build, not a certified stable release. Previous manifest verified versions retained; target 14.371 / 6.1.2.

## 0.9.943 — Quality of Life, Bug Fix & Compatibility Update

- **Pact of the Tome:** import the existing `readAdvancementRecords` helper to prevent a ReferenceError when applying Tome selections. Thanks to the community reporter for identifying the missing import and proposing the correction. The acquisition and maintenance logic is unchanged.
- **Custom Background Gold Amount:** GM-configurable world setting, default 50 GP (0 disables the grant). The existing native starting-equipment budget handles this amount; previously embedded backgrounds and their snapshots are preserved. Other Background benefits are unchanged.
- **Suggested Custom Array:** apply the Dungeon Dudes example (17, 15, 13, 12, 10, 8) from GM settings. Values remain editable and are saved only with the settings form. The player-facing method remains Custom Array.
- **Compatibility:** target Foundry 14.371 and D&D5e 6.1.2. Retain the previous declared verified versions pending live GM/Player QA. No speculative core workarounds; the Character Migrator remains out of scope.

## 0.9.942 — Core Stabilization (Foundry V14 / D&D5e 6.1.x)

- **Hero conversion with source-specific Effects:** do not transplant incompatible features containing Active Effects across Warcraft class identity replacements; retire the previous grant tree and apply the replacement with native D&D5e Advancement to retain its own effects and activities (e.g. Paladin Lay on Hands → Death Coil).
- **Always Prepared across levels:** safely recognize a grant from a prior committed level when the original Actor, native ItemGrant ledger, source UUID and active feature all agree. Merge a duplicate normal spell acquisition into the established source-enhanced spell while preserving its free-use Activity and preparation status.
- **Retired Character Validator:** remove the GM repair wizard, exported validation API, context-menu entries, dedicated template/styles and Validator-only services. Preserve the Builder/Level Up prerequisites, transactional integrity and a separate read-only native Advancement completion gate. Character validation will return in a future independently scoped rewrite.
- **Foundry V14 data operators:** migrate Warcraft hero conversion and grant retirement field deletions from legacy `-=` syntax to `foundry.data.operators.ForcedDeletion`.
- **Compatibility:** declare Foundry V14.370 verified and D&D5e 6.1.1 verified; retain the previous minimum requirements and system maximum.
- **QA scope:** targeted code-level regression checks and ZIP integrity; live Foundry V14 tests are still required before calling the converted Paladin and older-grant merge fully validated.

## 0.9.941 — Warcraft Grant Reconciliation, Validator and Level 3 Conversion Fixes

- **Source-effective validation:** resolve Warcraft identity changes from the enabled official source replacements before comparing canonical class/subclass grants. Protect legitimate Death Knight, Shaman, Evoker, and Beast Master alternatives; the validation projection also reads effective sources on applicable repairs, rather than silently restoring an obsolete base-class feature.
- **Death Knight Smite retirement:** when Paladin’s Smite is replaced by Runic Smite, keep independently accessible Divine Smite but retire only the old feature-owned free casting pool, recovery, and grant-specific Forward Activities. Native grants now record a conservative mechanical reversal receipt. Existing 0.9.940 reconciliation history has a guarded fallback. Rune Strike's independent Runic Smite benefits remain intact.
- **Always Prepared ownership:** anchor the original preparation state to the spell rather than to the order of feature owners. Removing two grant sources in either order restores the previous normal state only after the final owner is removed; unknown histories do not get an invented state.
- **Ranger → Demon Hunter at class level 3:** compare native Advancement definitions and transplant eligible Fighting Style and Deft Explorer choices while preserving their embedded ownership and selected languages/expertise. Truly different features use the D&D5e native AdvancementManager to acquire required past-level grants. Cancel/restart remains covered by the existing Level Up draft rollback.
- **Base-class selection:** clicking the same pending class-base checkbox again deselects it; unselecting a Warcraft variant returns to the base class without changing a confirmed Actor.
- **Review:** show changed or retired free-casting spell-grant mechanics alongside Added Items and Removed or Replaced. No change to other modules' faction/renown or existing transaction/commit policy.
- **Verification:** syntax checked across JavaScript modules and 13 directed mocked source/integration scenarios passed against PHB 2024 and Warcraft source fixtures. Foundry 14 / D&D5e 6.1 live Player and GM testing is still required; this is not a claim of full in-game validation.

## 0.9.940 — Class identity and Free Level Up

- Class creation uses matching checkboxes for base classes and Warcraft variants. The book preview hides the Foundry advice icon while retaining its text and links.
- Level 3 identity choices show the class features for the selected progression. Flexible Warcraft identities can switch at level 3. Committed heroic classes keep their progression. Draconic Sorcery shows both available identities in the native subclass step for an undecided Sorcerer.
- GMs can select Free Level Up as an advancement method. Eligible characters can advance directly from their sheet and the completed transaction sets XP to the threshold for their new total level.

## 0.9.939 — Warcraft variants in the class list

- Expand a base class to choose its Warcraft variant during creation or multiclassing. The details panel shows the installed book entry and feature changes. Selecting the base class again keeps its normal progression.
- At class level 3, selecting a dedicated heroic subclass prepares the conversion for the existing Level Up review. Draconic Sorcery offers an inline Sorcerer or Evoker choice. Restart Class Selection still lets you revise the draft before committing.

## 0.9.938 — Warcraft class and subclass choices

- Choose the starting identity on the class page, also when adding a new class. Each option shows what it means for the character’s progression.
- At class level 3, confirm an unrestricted Warcraft identity on the Builder page and explore subclasses in the native D&D5e browser. Selecting a heroic subclass prompts when advancing from that step. Back returns to the native subclass choices and keeps earlier steps.
- Draconic Sorcery offers both ordinary Sorcerer and Warcraft Evoker progression. Hunter remains a Ranger identity with free subclass selection. The existing Beast Master level 6 choice remains available.

## 0.9.937 — Warcraft hero choices

- Start a Warcraft progression at class level 1 or choose it while reviewing subclasses at class level 3. Inspect the choices and confirm a conversion before it applies. Shared subclasses can retain their ordinary progression.
- Eligible Beast Masters can choose Roving or Pet Specialization at Ranger level 6. Character Validation offers that choice on existing characters and lets the GM review restricted Warcraft spells on the revised copy.
- Hero selection waits for the outgoing dialog to close before opening Advancement. Character creation progress can finish rendering after the draft is consumed.
- Warcraft 1.0.0 Pet Specialization render compatibility, world-ready Beacon initialization and updated Foundry text enrichment for subclass review.

## 0.9.936 — Optional Warcraft progression

- Choose a Warcraft class variant during character creation or multiclassing. A Paladin can become a Death Knight immediately or decide at Paladin level 3.
- Warcraft class spell lists honor subclass, hero variant and lineage prerequisites. Character Validation can remove a verified ineligible class-list grant on its revised copy.
- Warcraft Hunter Beast Masters choose Roving or Pet Specialization at Ranger level 6. Eligible older characters can review the choice in Character Validation.
- Change a Death Knight rune during advancement and select its weapon in the Long Rest panel. Blood Rune grants temporary hit points on inscription and after a Long Rest.
- Short Rest Hit Dice use the native roll with Troll Healing, Inner Peace and Quiet Contemplation. Beacon of Light assists with secondary healing from spells and Lay on Hands when Rules Assistance is enabled.
- Level Up preserves managed Heroic Inspiration and reopens the character sheet after completion. Warcraft features require the active Dungeons & Dragons: World of Warcraft module.

## 0.9.935 — Level Up and recovery

- Level Up compares Item and Active Effect game data by document ID. Foundry timestamps can change as documents move from the draft to the original Actor. Effects retain their source, duration and ordered changes.
- A GM can right-click the original Actor and select **Recover Failed Level Up** after a partial Level Up. When the original data still matches the linked backup, recovery lists the extra draft Items for confirmation, verifies the cleanup, and starts the next attempt with a fresh draft. The original Actor, safety backup and archived draft remain available. Conflicting data requires manual review.
- Weapon Mastery badges and Long Rest choices show the selected weapon names. Supplemental starting equipment and subclass previews resolve item names and icons from their compendiums.
- Native class choices during creation, Human Versatile and Circle of the Land use the owning Advancement and its Items. Level Up preserves unchanged Items and checks inventory revisions before committing.

## 0.9.933 — Advancement and Weapon Mastery compatibility

- Rebuilt from the supplied 0.9.931 installer. Iterate Foundry embedded Item collections directly in Level Up, Validate Character, and Long Rest badge updates.
- Resolve unqualified grants within their source compendium. College of Dance receives one Unarmed Strike from the canonical Dazzling Footwork grant.
- List selected weapons on the Weapon Mastery feature. Character Keeper updates the owning Advancement and the badge after a Long Rest swap, with support for legacy class-owned choices.
- Validate Fey-Touched on the native Advancement action. Clear the invalid choice while keeping the selection window open. Guided repair respects other acquisitions of the same embedded spell, including other levels of the same Advancement.

## 0.9.931 — Fey-Touched spell choice

- Level Up rejects a Fey-Touched spell choice outside level 1 Divination or Enchantment and returns the player to the native Advancement.
- Validate Character can replace an invalid Fey-Touched spell with an eligible option. It preserves Misty Step, the casting ability, the existing free-use state, and independently acquired spells.

## 0.9.930 — Native Advancement record integrity

- Save and verify ItemGrant and ItemChoice records with a whole-collection update. This covers High Elf cantrip swaps, Circle of the Land terrain swaps, managed spell choices, Eldritch Invocation and Metamagic choices, and native spell grant reconciliation.
- Restore links when a prior save embedded a replacement operation inside an Advancement record and the intended Items can be verified by their original Advancement. Level Up repairs the draft, and Validate Character offers the repair on the character copy.
- Preserve other grants, choices, and replacement history. Records with conflicting or unverifiable links remain available for GM review.

## 0.9.929 — Druid progression and High Elf rests

- Wild Shape reads Known Forms and CR from the Wild Shape Feature on PHB 3.0 and from the Druid class scales on earlier PHB data. Level Up tracks the four, six, and eight known-form totals at Druid levels 2, 4, and 8. The native Wild Shape Automation picker offers the known forms.
- The Circle of the Land terrain picker appears once in Character Builder. Its choice drives the native Advancement record, Circle Spells, and Nature's Ward through Level Up and Long Rest.
- High Elf cantrip replacement is available during Long Rest for both PHB lineage identifiers. Swapping the lineage spell retains its casting ability and native grant slot.
- Validate Character can fill missing known forms and reconcile mismatched terrain records on the validation copy. It recognizes proven merged and managed spell acquisitions.

## 0.9.928 — PHB 3.0 spell choices and Level Up completion

- Record Mystic Arcanum, Magical Discoveries, Arcane Trickster cantrips, and Primal Order: Magician in their source ItemChoices using the embedded Item IDs and source UUIDs. Reuse the Pact of the Tome ledger service.
- Retain the native acquisition and replacement history. A completed 0.9.927 Level Up draft can reconnect an unambiguous saved selection to its native ItemChoice before Commit.
- Validate Level Up completion before Review and require a live spell Item with matching source and Advancement origin for managed spell choices.
- Read both native scale paths for additional cantrips so Magician and Thaumaturge offer the feature choice independently of class cantrips.
- Configure Mystic Arcanum with an independent use recovered on a Long Rest, including spells that omit the slot-consumption flag and rely on the native default.

## 0.9.927 — Structured Item prerequisites

- Evaluate D&D5e Item prerequisites as either `identifier` or `type:identifier`. An explicit type must match the document type. Alternative prerequisites follow the system's any-match rule.
- Use the Actor's Items and the pending Level Up choices for Eldritch Invocation and Metamagic eligibility. Resolve supporting choices before dependent choices and account for Items removed during a replacement.
- Verify structured Item prerequisites at Character Creation and Level Up completion, and during Epic Boon claims. Level Up compares existing deficiencies with its baseline so previously missing requirements do not block unrelated progression.
- Reuse the existing Advancement utilities, completion gate, and native D&D5e validators. Foundry runtime QA remains pending.

## 0.9.926 — Warlock Level 1: Class Cantrips and Managed ItemChoice Completion

- Read the structured `ScaleValue.configuration.identifier: cantrips-known` first (legacy display-name fallback retained) in creation, Level Up, and Character Validation. PHB 3.0 labels this scale simply `Cantrips`; Warlock level 1 now requests two ordinary class cantrips without changing other spellcasting formulas.
- After Pact of the Tome creates exactly three cantrips and two level-1 rituals in the Character Builder UI, reconcile the two original native `ItemChoice.value.added` records using actual created spell Item IDs and source UUIDs; restore native `flags.dnd5e.advancementOrigin` / `advancementRoot` so the existing Advancement Completion Gate can prove these choices are resolved.
- Introduce reusable, narrowly-scoped `ManagedItemChoiceLedgerService` which matches CB-owned ItemChoices by source-structured spell level and choice count, not PHB IDs or display names; fail on ambiguous or incomplete acquisition instead of fabricating native selections.
- Update Pact maintenance/reselection to replace the corresponding native ledger references; preserve previous ledger on failed acquisition via rollback.
- Preserve the v0.9.925 temporary native-popup interception, original Advancement definitions, Species/Background native behavior, third/full/half/pact/artificer spellcasting formulas, Commit and HIM integration. Foundry runtime QA remains required.

## 0.9.925 — Warlock Pact of the Tome Native ItemChoice Interception

- Fixed the D&D5e 6.1 keyed Advancement collection merge issue that let native **Book of Shadows Cantrips** and **Book of Shadows Rituals** run alongside the Character Builder UI. Interception now applies `foundry.data.operators.ForcedReplacement.create` to the temporary granted Feature, rather than an ordinary merge which retained both native `ItemChoice` keys.
- Immediately verifies that the managed keys really disappeared before the native manager can synthesize dependent steps; fails explicitly if the Foundry replacement API is unavailable or removal is ignored.
- Preserves original source Advancements in the completed Draft, as well as all other native grants, Species/Background flows, and Warlock's native Invocation selection (only its dependent Tome spell choices are managed by CB).
- Adds a manager-scoped `dnd5e.preAdvancementManagerComplete` safety guard: if an updated system bypasses interception, a newly granted Feature with a CB-managed ItemChoice already filled natively is rejected before changes reach the Draft.
- Includes regression fixtures using real PHB 3.0 records and a DataModel mock that reproduces D&D5e's merge behavior to prevent recurrence.
- No changes to spellcasting progression, Artificer, Third Casters, Actor Commit/rollback or Heroic Inspiration Manager integration. Runtime verification with a Player/GM in Foundry 14 + D&D5e 6.1.x remains pending.

# Changelog

## 0.9.924 — D&D5e 6.1 / PHB 3.0 Feature Advancement compatibility (QA candidate)

- Declared D&D5e relationship support through **6.1.999**, with 6.1.0 as the compatibility target. This is a version declaration, not a guarantee that future patch releases cannot change behavior. Foundry Player/GM QA remains required.
- Added a manager-scoped bridge for the public `dnd5e.advancementCreateItemData` hook. It prevents newly-granted Features from opening native ItemChoice steps for benefits already handled by CB, then restores those source Advancement definitions to the committed Draft; unrelated native steps are untouched.
- CB-owned Feature choices addressed: Warlock Pact of the Tome, Eldritch Invocations on Level Up, Mystic Arcanum, Sorcerer Metamagic, Bard Magical Discoveries, Druid Primal Order: Magician, and Rogue subclass Spellcasting cantrip choices. Native choices without an established CB handler remain native (including Background, Species, Magic Initiate, Ritual Caster, fighting-style selections and ASI).
- Warlock Invocations now read the granted Eldritch Invocations Feature's ItemChoice, with fallback to older class-embedded Advancements. When the source specifies a structured Feat subtype restriction but no explicit pool, CB resolves choices from enabled source indexes.
- Sorcerer Metamagic reads/writes the Advancement from its granted Feature, including its source ItemChoice pool and recorded acquisition values. Legacy class-embedded choices remain a fallback.
- The existing CB-owned Invocation acquisition suppresses only overlapping native choices on the acquired Feature (not its other Advancements) and restores source data afterwards.
- No modifications to spellcaster progression formulas, Actor Commit/rollback, HIM integration, Background/Species UX or Player Sheet Integrity. In particular, no code was reused from the discarded v0.9.922.
- Static source fixtures and mocked bridge regression tests included in the separate QA report; live Foundry tests are pending.


## 0.9.923 — Safe Native Additional Spell Progressions (rebased on 0.9.921)

- **Base is the user-supplied stable 0.9.921, NOT 0.9.922.** Only supplemental native progression support was added.
- A new service reads registered additional D&D5e progression definitions (`CONFIG.DND5E.spellProgression` / `spellcasting`), class-level divisor and rounding, and the native slot table. This enables the `artificer` progression without class/book/compendium hardcodes.
- Creation, Level Up, Validator, Runtime and subclass spellcasting now defer to the supplemental service **only for previously unsupported progression identifiers**.
- All legacy `full`, `half`, `third`, `pact` calculations remain EXACTLY as implemented in 0.9.921 in each consumer, including the Arcane Trickster/Eldritch Knight Level Up third-caster thresholds.
- No changes to Commit/rollback, Player Sheet Integrity, ASI, source choice policy, Keeper cadence, or source material. The known external managed-Item transaction conflict is separately pending and not claimed fixed.
- Local regression QA verifies native Artificer access and preservation of legacy spell-level logic. Foundry Player/GM live QA remains required.


## 0.9.921 — Generic Subclass Spellcasting Resolution

### Third-party / homebrew subclass spellcasting
- Level Up now recognizes a subclass's native `system.spellcasting.progression` and ability when the parent Class has `progression: none`, without requiring Fighter, Rogue, or any specific third-party class identifier.
- Reads native subclass `ScaleValue` progression for Cantrips Known and Max Prepared Spells; respects `system.spellcasting.preparation.formula` when it references the subclass scale. Data-model records override inconsistent feature-description tables.
- Resolves spell lists in a conservative order: native D&D5e subclass Spell List registry, an explicitly configured native source field, a uniquely identified list in the subclass's granted Spellcasting Feature, then registered class lists. Never assumes all third-casters use Wizard.
- For descriptions containing a single explicit class spell-list reference, only a list confirmed present in D&D5e's native spell-list registry is accepted. Conflicting lists are not guessed, and unresolvable spell sources produce a visible explanation and prevent completing an invalid spell selection.
- Preserves class/subclass attribution, spellcasting ability, native spell Item creation/preparation flags, Source Registry prioritization, and the native Advancement grants.
- Existing Eldritch Knight and Arcane Trickster legacy fallback counts and fixed Mage Hand handling remain narrowly available for prior content lacking structured scale/progression data; structured data takes precedence.
- Level Up commit spell-level validation now uses the discovered subclass's actual spellcasting progression rather than restricting the check to Fighter/Rogue.

### Regression scope
- Source changes are limited to subclass spellcasting resolution, Level Up spell choices, the matching commit guard, and explicit unresolved-list presentation.
- Creation/class-list management, multiclass mechanics, Player Sheet Integrity, Weapon Mastery (Topple/Graze/Cleave), Cutting Words, Glancing Blows, ammunition, managed summons, and Draft Cleanup are unchanged.
- Fixture QA covers the reported Monster Hunter / Occultist Guild / Spellcasting JSONs: 2 cantrips + 3 level-1 spells at class level 3, third cantrip at level 11 (native ScaleValue), prepared scale at level 16, feature-text Wizard source, alternative Druid-list subclass, native subclass list priority, legacy EK/AT, and missing-list safety.

## 0.9.920 — D&D5e 6 Structured Recent Roll Registry

### Cutting Words — structured ChatMessage discovery
- Fixed **Bard — Cutting Words** failing to find recent eligible rolls after the D&D5e 6.x ChatMessage migration. The shared Recent Roll Registry no longer reads the removed legacy `flags.dnd5e.roll.type` contract.
- Attack rolls are now discovered from D&D5e's structured `ChatMessage.type === "attack"` messages. Eligibility is intentionally independent of hit/miss state, target AC, or any success/failure evaluation: the latest eligible Attack Roll made by the targeted Actor remains available for the GM's adjudication.
- Ability, Skill, and Tool checks are now discovered from `ChatMessage.type === "check"` plus the native `message.system.ability`, `message.system.skill`, `message.system.tool`, and `message.system.type` fields. Native Initiative checks are explicitly excluded from Cutting Words eligibility.
- Pending damage discovery now uses `ChatMessage.type === "damage"`, preserving the existing friendly-target Cutting Words flow that arms the Bardic die reduction against the latest pending Damage message before HP/Temporary HP are changed.
- The registry continues to prefer the shared roll-resolution queue's finalized public `currentTotal` when available, so already-resolved public modifiers are included exactly once.

### Regression / compatibility scope
- No chat HTML parsing was added and no rendered-card structure is used for roll discovery.
- Cutting Words service behavior, Bardic Inspiration consumption, Weapon Mastery/Topple, Graze, Cleave, Blind Skill & Tool Checks, Glancing Blows, Require Ammunition, Advancement, and Managed Summons are intentionally unchanged.
- D&D5e compatibility verified target updated to **6.0.6**; the supported system range remains 6.0.0–6.0.999.

## 0.9.919 — Glancing Blows Homebrew

### Glancing Blows — native per-target damage multipliers
- Added **Glancing Blows** as an optional Rules Automation Assistance homebrew, **Off by default**. The GM can enable the rule and open **Configure** without changing any existing world's combat rules automatically.
- Added four fixed attack-margin bands around the recorded target AC: `>= +1`, `0`, `-1`, and `<= -2`. Every band can be enabled independently. Defaults are `1`, `½`, `¼`, and `0` respectively.
- Multiplier choices use D&D5e's native damage-multiplier vocabulary (`0`, `¼`, `½`, `1`). Character Builder reads the native Damage Application component labels when available and keeps only a compatibility fallback for those same values.
- Resolution is per target. One attack can therefore resolve as a normal hit against one target, a half-damage or quarter-damage Glancing Blow against another, and a miss against another according to each target's recorded AC.
- Character Builder supplies only the target multiplier through D&D5e's native `DamageApplicationElement` options. D&D5e remains authoritative for the damage roll, resistance, vulnerability, rounding, HP changes, and the final Apply Damage action. No custom damage arithmetic or HP application was added.
- Unchecked margin bands fall back to D&D5e's normal hit/miss result. Native critical and fumble states always take precedence over the homebrew bands.
- Attack-card decoration is presentation-only and does not rewrite D&D5e's stored hit/miss result, preserving native downstream attack semantics.

### Regression scope
- No changes to Advancement, Player Sheet Integrity, Require Ammunition, Weapon Mastery, Managed Summons, Character Keeper, or Item Creator integrations.
- Preserves the live-validated v0.9.918 linked Cast Activity and Require Ammunition fixes.

## 0.9.918 — Linked Cast Activities + Require Ammunition Wrapper Contract

### Player Sheet Integrity — native linked Cast Activities
- Fixed the Unprepared Spell Usage guard incorrectly blocking spells invoked through D&D5e native `CastActivity` documents, such as spells granted directly by equipment or features.
- Character Builder now recognizes the actual D&D5e linked-spell lifecycle instead of treating the hidden cached Spell Item as a normal spellbook cast.
- Authorization is generic and content-agnostic: the cached spell's native `flags.dnd5e.cachedFor`, the prepared usage `cause.activity`, and the resolved linked `cast` Activity must all agree on the same Actor.
- Ordinary unprepared spell usage remains protected. No Item Creator, item-name, spell-name, or campaign-specific exception was added.

### Require Ammunition — libWrapper gate semantics
- Changed the `AttackActivity.prototype.rollAttack` interception from libWrapper `WRAPPER` to `MIXED`, matching the rule's intentional ability to stop an attack when no eligible ammunition exists.
- The gate behavior is otherwise unchanged: with ammunition Character Builder immediately chains to D&D5e; without ammunition it shows `No eligible ammunition is available in this character's inventory.` and stops the attack.
- D&D5e remains authoritative for ammunition selection, magical ammunition bonuses, quantity consumption, damage linkage, and auto-destroy.

### Regression scope
- Preserves the v0.9.917 Background Advancement transaction fix and the validated Topple, Graze, Cleave, Blind Skill/Tool, and native ammunition behavior.
- Draft Actor cleanup timing remains a minor backlog item and is intentionally unchanged.

## 0.9.917 — Background Advancement Transaction Identity

### Background completion — native transaction result
- Fixed a false `Background Advancement was cancelled.` result that could occur after D&D5e had already completed the native Advancement successfully.
- Character Builder now identifies the Background created by the active transaction from the transaction delta (`beforeItemIds` → newly created Background) instead of requiring the materialized Background to preserve the source `system.identifier`.
- This covers third-party Backgrounds whose source identifier is blank or is normalized by D&D5e during embedded Item creation without adding content-specific exceptions or names.
- Ambiguous transactions are not guessed: if more than one new Background exists, native provenance is preferred, then a unique source identifier match; otherwise the transaction fails safely.
- Class, Species, Subclass, Multiclass, ItemGrant, Metamagic, Eldritch Invocation, and other Advancement resolution paths are intentionally unchanged because no equivalent failure has been reproduced there.

### Regression scope
- Added regression coverage for both no-step and interactive Background transactions where the source identifier is blank and the materialized Background receives a normalized identifier.
- Preserves the complete v0.9.916 chat/roll modernization, Require Ammunition scope, Weapon Mastery behavior, and compatibility declarations.

## 0.9.916 — Foundry 14 Chat / Roll Modernization + Require Ammunition

### Blind Skill & Tool Checks — Foundry 14 visibility fix
- Migrated the per-roll visibility override from deprecated `CONST.DICE_ROLL_MODES.BLIND` / `"blindroll"` to Foundry VTT 14's modern Chat Message visibility key `"blind"`. D&D5e 6.x continues to own the roll configuration and final message creation.
- Removed the GM bypass. When the world option is enabled, eligible Skill and Tool checks are Blind regardless of whether a Player or GM clicked the roll; GMs still receive the complete result while Players do not.
- Removed the legacy `flags.dnd5e.roll.type` check from this path and trusts the D&D5e 6.x Skill/Tool post-configuration hook contracts instead.

### Weapon Mastery Chat Assistance — final-render authority
- Moved Weapon Mastery DOM enrichment to D&D5e's final `dnd5e.renderChatMessage` lifecycle, after the structured ChatMessage Data Model has rendered native attack summaries. This avoids trying to modify Topple markup before D&D5e inserts it.
- Topple now anchors the calculated `DC <value> CON` directly beside the native mastery link/text and continues to derive the DC from the attack ability recorded on the actual AttackMessage plus the Actor's proficiency bonus.
- Existing Graze/Cleave structured actions and D&D5e `type: "damage"` message flow are preserved; Character Builder does not duplicate the native mastery label/link.

### Chat hook modernization
- Removed all Character Builder registrations of the deprecated core `renderChatMessage` hook from Weapon Mastery, Managed Summons, Concentration decisions, and Player Sheet Integrity.
- Modern chat decorators now consume `HTMLElement` directly through `renderChatMessageHTML`; Weapon Mastery uses the later D&D5e-specific render hook because it depends on fully rendered structured attack content.

### Require Ammunition
- Removed the former **Homebrew — Ammunition Automation** selection/persistence/footer layer. Character Builder no longer selects ammunition, remembers stacks, displays remaining quantity, consumes ammunition, or calculates ammunition bonuses.
- Added **Require Ammunition** as a new Rules Assistance option, **Off by default**. For a Weapon Attack with the Ammunition property, Character Builder checks D&D5e's own prepared ammunition options and blocks the attack only when none has usable quantity.
- The blocked attack shows exactly: `No eligible ammunition is available in this character's inventory.`
- If eligible ammunition exists, Character Builder performs no further ammunition work. D&D5e owns the normal roll-dialog selection, quantity consumption, magical attack/damage bonuses, damage linkage, auto-destroy, and all native ammunition behavior. The removed rule's stored setting is not promoted into the new gate; worlds opt into Require Ammunition explicitly.

### Scoped window priority polish
- Starting Character Creation or Level Up now minimizes the target Actor sheet when that sheet is already open. Multiclass and native Advancement flows launched inside those transactions inherit the same foreground-safe state. The sheet is minimized, never closed.

### Compatibility
- Verified development target updated to **Foundry VTT 14.368 + D&D5e 6.0.5** while retaining Foundry 14.367 minimum and D&D5e 6.0.0–6.0.999 compatibility declarations.

## 0.9.915 — Managed Summons Lifecycle v2

### Generic fresh-summon HP reconciliation
- Moved fresh-summon Current HP reconciliation out of Primal Companion and Find Steed source policies into the generic Managed Summons materialization pipeline.
- After D&D5e finishes profile, ActorDelta, spell-slot scaling, Active Effects, and derived statistics, every fresh managed summon is reconciled with `Current HP = final Max HP`. Character Builder never re-calculates or adds the bonus itself, so the operation remains idempotent if D&D5e later fixes the linked-summon Current HP gap natively.

### Concentration / known policy / ambiguity lifecycle
- Concentration remains authoritative when present: concentration-bound managed summons are cleaned only after the D&D5e/Foundry concentration effect is confirmed ended.
- Existing source-specific policies remain automatic for Primal Companion, Find Steed, Find Familiar, and Mage Hand.
- Generic non-concentration summons are no longer guessed to be unique or stackable. If a new summon from the same summoner + source Item + Summon Activity finds an earlier managed instance, the active GM receives a private **Replace Previous / Keep Both** chat decision.
- Replacement is instance-safe: a multi-creature current invocation is preserved as one instance while all selected earlier managed Actors/Tokens from the same source Activity can be removed.

### Zero-HP GM decisions
- Managed summons now detect a real transition to 0 HP and create one private GM decision for that zero-HP cycle. Generic summons offer **Remove Summon / Keep Summon**. Keeping at 0 HP does not spam repeated cards; restoring HP rearms the next zero-HP cycle.
- Primal Companion additionally offers **Spend Slot & Revive**, consuming one currently available spell slot from the owning Ranger and restoring the same managed companion to its final Max HP. The transaction validates the current zero-HP event and slot availability and attempts to refund the slot if the HP update fails.
- The Primal Companion card notes that the tabletop rule still requires its in-world revival time; Character Builder handles only the resource transaction and existing-Actor restoration.
- Decision buttons are GM-only and only the active GM can execute them, preventing duplicate lifecycle commits across multiple connected GMs.

## 0.9.914 — Creation Flow Integrity + Species Rest Choices

### Character Creation — Free Browse / Ordered Commit
- Added authoritative creation-step dependency gates in the canonical order **Ability Scores & Background → Species → Class → Spell Selection → Starting Equipment → Review**.
- Every tab remains available for browsing, searching, source previews, document inspection, and Compendium study even when it is not yet eligible for a state-changing selection. Sidebar steps now report **Complete**, **Current**, or **Browse Only**.
- Selection/commit handlers enforce prerequisites in code rather than relying only on disabled controls. Editing an already-confirmed earlier stage marks dependent later stages for reconfirmation, preventing hybrid Draft states. Finish Character remains the final all-stages validation barrier.

### High Elf — Long Rest cantrip replacement
- Added a dedicated **High Elf — Replace Cantrip** Character Keeper action on Long Rest. The current racial cantrip is resolved by ItemGrant/Advancement/Character Builder provenance rather than by spell name.
- Replacement is strictly one-for-one and is limited to enabled-source Wizard cantrips. The new spell preserves the High Elf grant's casting ability, `sourceItem`, Advancement origin/root, native ItemGrant slot, and Character Builder ownership metadata.
- The PHB ItemGrant `configuredUuid` remains the original racial grant identity while its current `sourceUuid` follows the replacement, so later integrity reconciliation continues to recognize the mutable High Elf slot instead of restoring a second Prestidigitation.

### Character Builder Tool — Default Group
- Added separate **Default Group** and **Working Group** selectors. Default Group is a hidden World setting and persists across Tool reopen/reload; Working Group is session-local and initializes from the default each time.
- **All Characters** remains available for temporary work. If the saved native Group no longer exists, Character Builder safely clears the stale default and falls back to All Characters.

### Window safety — scoped foreground priority
- Replaced the old Foundry-wide modal blur/inert trap with z-order priority. Character Builder/native Advancement transactions stay above ordinary applications without disabling the rest of Foundry.
- Compendium Browser, Item/Journal details, pickers, and other inspection/reference windows are legitimate children and may appear above the active transaction. Protected confirmations retain single-instance/double-submit safety without a global interaction blocker.

### Compatibility
- Verified development target updated to **Foundry VTT 14.368 + D&D5e 6.0.4** while retaining Foundry 14.367 minimum and D&D5e 6.0.0–6.0.999 compatibility declarations.
- Ranger 2024 spell preparation from v0.9.913 is preserved unchanged after live validation.

## 0.9.913 — Post-Migration Spell Authority + Ranger 2024 Preparation

- Returns to the normal `v0.9.9xx` development line after the temporary `v0.9.x1–x4` D&D5e 6.x migration series. Runtime migration fixes from x4 are preserved.
- **Spell Preparation Authority:** direct player edits to `Spell.system.prepared` are now governed independently from any one Keeper screen. Protected class spell preparation cannot be bypassed through the native sheet, alternate sheets, macros, or direct player Item updates; GM administration and Character Builder-authorized transactions remain available.
- **Caster audit boundary:** Bard, Cleric, Druid, Paladin, Ranger, Sorcerer, Warlock, and Wizard now share the same preparation-authority resolver while keeping their own cadence/policy.
- **Ranger 2024 — Character Creation:** the full eligible Ranger class list is still materialized, but creation now requires the initial ordinary prepared list. Level 1 selects exactly two eligible level-1 Ranger spells. Always Prepared class-feature spells are excluded from ordinary preparation slots.
- **Ranger 2024 — Level Up:** when `@scale.ranger.max-prepared` increases, the Level Up flow asks only for the additional `+N` ordinary prepared spells. Levels where the limit does not increase create no preparation choice. Newly unlocked Ranger list spells are still materialized automatically.
- **Ranger 2024 — Long Rest:** Character Keeper adds an optional one-for-one replacement transaction: choose one ordinary prepared Ranger spell to remove and one eligible ordinary unprepared Ranger spell to prepare. Always Prepared / feature-granted spells cannot be removed or used to consume the ordinary limit.
- **Keeper preparation UX:** full-refresh preparation screens gain stable `All`, `Prepared Only`, and `Selected Only` filters plus an explicit `Clear Selection` action while preserving pending choices across filtering/search.
- **Transactional Modal Safety:** Character Creation discard, Level Up confirmations, and Character Keeper discard/recovery confirmations now use the shared protected-transaction modal layer with background blocking, deterministic foreground ordering, and single-submit protection.
- **Configure Potions UX:** multi-Activity Healing Potion selection is now kept inside the protected modal stack so the picker cannot be lost behind the configuration window. Healing mechanics are unchanged.
- **Player Sheet Integrity:** existing HP/Token-HUD protection remains authoritative at the native Token attribute boundary, including zero-value edits, without intercepting normal damage/healing Activities.
- **Compatibility:** Foundry VTT 14.367+; D&D5e 6.0.0–6.0.999. No generic normalization of upstream PHB legacy ActiveEffect paths is introduced in this release.

## 0.9.x4 — D&D5e 6.x Residual Contract Normalization

- Preserves the live-validated x3 behavior: persistent global Chat Action labels, Graze, Cleave, Bardic Inspiration, Concentration keep/drop and native expiry, Agonizing Blast, Wizard/Druid Keeper flows, War Bond, Wild Shape/Transform restore, Blind Skill/Tool Checks, and Managed Summons.
- **Topple:** AttackMessage `system.mastery` is now authoritative after D&D5e has accepted the mastery for the roll, avoiding false negatives from reconstructed/snapshot Item `masteryOptions`. The DC enrichment also anchors directly to the native Topple mastery link/supplement and remains re-render/F5 safe. Usage-card mastery actions still use D&D5e `masteryOptions` as the pre-roll ownership gate.
- **Mage Armor / Armor of Shadows:** migrated target capture to `messageConfig.data.system.targets`, usage spell level to `message.system.level`, and Activity Effect resolution to async `getApplicableEffects()`. External Effect-profile UUIDs are preserved across the GM socket path; local Item Effects remain a migrated/homebrew fallback.
- **Lay on Hands — Remove Poison:** migrated source validation to `getAssociatedItem()` / `getAssociatedActivity()` / `getAssociatedActor()` and target resolution to structured `message.system.targets`, retaining old flags only as a historical-message fallback.
- **Empowered Evocation:** migrated Cast→Damage ancestry from legacy `originatingMessage` flags to D&D5e 6.x `system.origin` / `getOriginatingMessage()` while preserving the existing latest-unused-cast fallback for damage paths that do not carry an explicit origin.
- **Physical Item rarity:** Source Registry and Equipment Shop now index/read persisted `system.rarities[]` instead of the 5.3.3 `system.rarity` shim.
- **Known Forms movement:** compendium Beast indexing now reads the canonical `system.attributes.movement.speeds.fly` path instead of the compatibility shim.
- **Compatibility:** Foundry remains 14.367; D&D5e support is explicitly bounded to **6.0.0–6.0.999**, verified on the 6.0.2 contract line.

## 0.9.x3 — D&D5e 6.x Chat Actions / Effect Source Normalization

- Preserves the validated v0.9.x1 Creation/Level Up baseline and the working x2 Graze, Cleave, and Bardic Inspiration runtime behavior; this remains a migration/normalization patch rather than a feature redesign.
- **Global Chat Action Label Layer:** D&D5e 6.x executable Activity actions now display the semantic label already supplied by the system (`aria-label`) beside their icon. The rule is generic across native action rows, so Attack, Damage, Refund Resource, Consume Resource, and future labeled Activity actions do not require Item-by-Item patches. Because the label is derived on every native render, it also survives chat reload/F5.
- **Weapon Mastery:** Graze/Cleave remain structured third actions gated by D&D5e's native weapon mastery ownership. Hit/miss never controls their visibility or appearance. Topple enrichment now re-scans reloaded chat and appends a compact `DC <value> CON` beside the native Topple mastery line, using the ability actually recorded for the attack.
- **Shared ActiveEffect Source Resolver:** added a D&D5e 6.x source-resolution layer that prefers `getSource()` / `getSourceActor()`, understands structured `system.origin`, Activity → Item → Actor chains, `matchesOrigin()`, native concentration Item references, and migrated 5.3.3 fallbacks. Bardic Inspiration, contextual effects, Concentration display, target-damage riders, Agonizing Blast binding, and War Bond origin matching now use the normalized contracts where applicable.
- **Chat target/usage normalization:** source-target damage riders now prefer `message.system.targets` and `message.system.level`, retaining old flags only as historical migrated-message fallbacks.
- **Native Active Effect lifecycle:** incorporates the x2a hotfix validated live with timed Bless expiry. Character Builder no longer duplicates D&D5e 6.x finite-duration or native Rest expiry deletion; module-specific consequences may still react to the system's delete lifecycle.
- **D&D5e compatibility metadata:** minimum remains 6.0.0, verified target updated to 6.0.2, with no hard maximum gate. 6.0.2 is treated as a fixes-only system update and does not expand this patch's functional scope.

## 0.9.x2a — D&D5e 6.x Active Effect lifecycle hotfix

- Removed the legacy world-time Concentration finalization bridge. D&D5e 6.x now owns finite Active Effect expiry and native dependent cleanup; Character Builder no longer calls `Actor#endConcentration()` after `duration.expired`, avoiding a second delete of the same effect/dependents.
- Narrowed post-rest effect cleanup so Character Builder no longer re-deletes native `duration.expiry` / D&D5e rest-expiry effects after the system rest workflow. CB-owned legacy/custom rest declarations remain supported.
- No changes to the x2 Weapon Mastery or Bardic Inspiration behavior.

# Character Builder v0.9.x2 — D&D5e 6.x Runtime / Chat Contracts Pass 1

- Preserves the live-validated **v0.9.x1** Creation, Level Up, Advancement, Ghost Tool, Warlock 1→20, and migrated-Actor baseline. This patch translates existing runtime assistance instead of redesigning validated systems.
- **Weapon Mastery Chat Assistance:** migrated the 5.3.3 flags/DOM contract to D&D5e 6.x structured Usage/Attack/Damage messages and public message association helpers.
- **Attack Card UX:** native **Attack** and **Damage** actions now receive visible labels. Eligible **Graze** or **Cleave** appears as a third action in the same native action row.
- **Mastery privacy:** Graze/Cleave visibility is gated by D&D5e's own `weapon.system.masteryOptions`, so the Actor must actually have mastery of that weapon. Hit/miss never controls button visibility, enabled state, or appearance.
- **Graze / Cleave:** custom damage is posted as a D&D5e 6.x `type: "damage"` message with structured `system.activity`, `system.item`, `system.origin`, and target data. No legacy roll flags are created.
- **Topple:** the calculated DC is appended beside D&D5e's native mastery link and uses the ability/attack mode actually recorded on the 6.x AttackMessage.
- **Bardic Inspiration Assistance:** source resolution now prefers D&D5e 6.x `ActiveEffect.getSource()` / `getSourceActor()` and understands Activity → Item → Actor origins while retaining historical migrated-world fallbacks.
- **Foundry v14 data operators:** runtime `-=...` deletion writes were replaced with `ForcedDeletion`; the migration-safe full Advancement replacement path uses `ForcedReplacement`.
- D&D5e package compatibility remains minimum **6.0.0**, verified **6.0.1**, with no hard maximum gate.

## 0.9.x1 — D&D5e 6.x Migration / Advancement Contracts

- Continues the D&D5e 6.x compatibility migration from the x12 foundation snapshot.
- Uses D&D5e 6.x `Advancement.name` instead of the deprecated live `Advancement.title` getter, while still reading legacy raw `title` only from historical Character Builder snapshots.
- Normalizes ScaleValue/name matching globally, restoring class progression lookups such as Warlock Cantrips Known.
- Normalizes managed Advancement detection globally, including Warlock Eldritch Invocations and Sorcerer Metamagic.
- Migrates Feat prerequisite checks from deprecated `validatePrerequisites(actor, options)` to `assertPrerequisites(actor, options)`.
- D&D5e package compatibility is minimum 6.0.0, verified 6.0.1, with no hard maximum gate.
- Preserves existing Character Builder behavior; this is a compatibility/normalization build, not a feature redesign.

## 0.9.9x12 — D&D5e 6.0.0 Foundation Pass 1: Content Source Indexing

### Migration baseline
- Starts the Character Builder compatibility line for **Foundry VTT 14.367+ / D&D5e 6.0.0**. D&D5e 5.3.3 is frozen and no new compatibility work is added to that system line.
- This is a staged migration/test build, not a declaration that every Character Builder feature has already completed 6.0.0 regression. Existing behavior is intentionally preserved while contracts are normalized pass by pass.

### Compendium / Content Sources
- Updated `SourceRegistry` compendium indexing for D&D5e 6.0.0. Character Builder no longer requests `system.source.rules` as a child projection while D&D5e 6.0.0 already indexes the parent `system.source` object.
- Updated `ContentSourceService` discovery for the same parent-object contract. This removes the Foundry backend projection collision that produced `Cannot create property 'rules' on number '1'` when opening Character Builder or Character Builder Settings.
- Preserves the complete `system.source` object in source indexes instead of reconstructing or flattening its `rules` / `book` children.
- No Character Creation, Level Up, Keeper, Validator, runtime-assistance, Managed Summons, roll, or Active Effect behavior was intentionally redesigned in this pass.

## 0.9.9x11 — Concentration Completion + Ghost Tool Reconciliation + Ammunition Assistance

### World Time — residual Concentration finalization
- Preserves the validated x10 model in which Foundry VTT 14 is the sole authority for finite Active Effect expiry. Character Builder still never deletes ordinary seconds/minutes/hours/days effects.
- Added one post-expiry bridge for the concentrating Active Effect itself: after Foundry marks it expired, the active GM waits for the native update stack to finish, re-resolves the live Actor/effect, confirms that it still exists and is still expired, and then calls D&D5e's native `Actor.endConcentration()` once. This closes the x10 case where Bless target effects expired correctly but the caster's Concentration marker remained.

### Character Creation / Validator — Ghost Tool Entries
- Added transaction-final Tool reconciliation for D&D5e 5.3.3 `TraitAdvancement` rollback residue. Finish Character compares the completed Draft against the Actor's pre-commit Tool state and removes only newly materialized, unreferenced, default-shaped proficiency-0 Tool mappings; a pre-existing Tool entry is restored exactly instead of inferred from its current value.
- Character Validator now performs the same provenance-first check retroactively. Final Trait grants/choices and canonical build references protect legitimate Tools. A provably orphaned default proficiency-0 mapping receives a safe repair; a zero-rank Tool containing meaningful custom configuration is preserved and reported for review.
- The cleanup is intentionally Tool-specific in this release. The native source audit found the reproduced residual pattern in the dynamic `system.tools` MappingField; no speculative cleanup was added to unrelated Traits.

### Homebrew — Ammunition Automation v1
- Added **Homebrew — Ammunition Automation** as an opt-in Rules Assistance rule, **Off by default**. When disabled, Character Builder adds no ammunition policy and leaves D&D5e's native behavior untouched.
- When enabled, eligible ammunition weapon attacks resolve compatible live consumable stacks across the Actor inventory, including Items stored in native Containers. One compatible stack is selected automatically; multiple stacks use a compact selector with labels such as `Arrow — 20`, `Arrow — 15 (Quiver)`, and `Arrow +1 — 5 (Quiver)`.
- Players may remember a selected stack for that Weapon Attack Activity until it becomes unavailable or they choose **Ask every attack** from a subsequent attack-card footer. Depleted/removed preferences invalidate automatically.
- The selected real Item ID is passed into D&D5e 5.3.3's native Attack Activity. D&D5e remains authoritative for attack/damage magical ammunition bonuses, attack-time quantity consumption, auto-destroy, and damage linkage. Character Builder does not rewrite the weapon or duplicate the ammunition mechanics.
- The same Attack Roll message receives a compact remaining-ammunition footer after native consumption. Fired ammunition is consumed on the Attack Roll whether the attack hits or misses; cancelling before a roll consumes nothing.
- No Character Builder-specific automation for poison, elemental riders, saves, conditions, or other special ammunition effects is introduced. Any mechanics D&D5e already natively understands remain system-owned.

## 0.9.9x10 — Native World-Time Lifecycle + Find Steed Completion

### Active Effects — native World Time authority
- Rebuilt the duration work from the validated x8 baseline. Character Builder no longer runs a second finite-duration deletion engine: Foundry VTT 14's native ActiveEffect registry is the sole authority for seconds/minutes/hours/days and World Time jumps.
- Removed the old Long Rest fallback that treated any finite duration as proof of transience. Short/Long Rest cleanup now acts only on effects whose lifecycle explicitly declares that rest; a 10-hour effect therefore survives an 8-hour Long Rest with its remaining World Time duration.
- Concentration remains native. Managed Summons now also treats deletion of the actual concentrating Active Effect as a confirmed concentration-end signal, so World-Time expiry can clean concentration-bound managed summons without Character Builder attempting to delete the same Active Effect or call a competing expiry path.

### Paladin — Find Steed
- Added a source-specific Managed Summons policy for the 2024 Find Steed spell. A fresh Steed starts at the maximum HP already derived by D&D5e instead of retaining the source profile's stale current HP.
- Find Steed is exclusive by caster/source: a successful new casting keeps the newly materialized Steed and removes that caster's previous Character Builder-managed Find Steed Token/Actor instance. D&D5e remains authoritative for profiles, AC, attacks, maximum HP, scaling, and eligibility.

### Homebrew — Blind Skill & Tool Checks
- Added the optional **Blind Skill & Tool Checks** world setting under Resources & Homebrew. Player Skill and Tool checks retain the full native roll dialog, Advantage/Disadvantage, abilities, and bonuses, but the final message is forced per-roll to Foundry's Blind GM visibility.
- The player's global Chat roll mode is never changed. Saving Throws, attacks, damage, Initiative, spell rolls, and GM-initiated checks are unaffected.

## 0.9.9x8 — Druid Wild Shape Stabilization

### Druid — Known Forms current-state badge
- Reworked **Known Forms** presentation as one current-state badge instead of one historical badge per Druid Level Up transaction. Creation, Level Up annotation refresh, and full metadata rebuilds now collapse legacy duplicates to the Actor's authoritative `knownWildShapeForms` state.
- Character Keeper form replacement performs the same reconciliation across the Actor, so an older Druid with accumulated Known Forms badges is repaired lazily the first time a known form is changed at Long Rest. No world-wide startup migration is required.

### Druid — Wild Shape restore lifecycle
- Added **Druid — Wild Shape Restore Lifecycle** as an independent Assistance Rule without replacing D&D5e transformation mechanics. `Restore Transformation` still calls the native `Actor5e.revertOriginalForm()` flow, but Wild Shape now clears remaining Temporary HP before D&D5e copies preserved state back to the original Actor.
- After native D&D5e damage reduces a Wild Shape Actor's real HP to 0, Character Builder invokes the same native restore function and clears Wild Shape Temporary HP. Reaching 0 Temporary HP alone does not restore the form.
- Detection is anchored to D&D5e's native transformation preset identity (`transformOptions.preset === "wildshape"`), so Polymorph and other native transformations remain untouched. A per-Actor guard prevents recursive or duplicate restore calls.

### Preserved behavior
- Wild Shape Temporary HP generation, including Circle of the Moon's native `3 × Druid level` result, remains system-owned.
- Beast selection continues to use D&D5e's native Transform/Compendium Browser flow; Character Builder does not intercept or filter that selector.

## 0.9.9x7a — War Bond Activation + Distribution Sanitation

### Fighter — Eldritch Knight: War Bond
- Hardened the **Bond with Weapon** interception against D&D5e's `preUseActivity` clone lifecycle. The hook now resolves the live Actor/War Bond Item before launching **Manage War Bonds**, instead of depending on the cloned Activity retaining a usable Actor reference.
- Activity matching is anchored to the source-native **War Bond → Bond with Weapon** identity, while the live manager still requires the real native Enchant Activity/capabilities before applying a bond. **Summon Weapon** remains untouched and fully native.
- Preserved the x7 War Bond slot, Broken Bond, native enchantment, drag/drop, Break Bond, and native `uses.spent` reconciliation behavior.

### Distribution sanitation
- Reduced the installable `docs/` directory to a single user-facing `Character-Builder-Manual.md`.
- Removed duplicated documentation screenshots; GitHub/manual documentation now reuses the same `assets/tutorial/` files required by the in-game tutorial.
- Removed internal protocol/reference documents and the old Foundry-page HTML from the installable module package.
- Removed the unused `item-grant-reconciliation-service.mjs` compatibility alias; the active runtime uses `ItemGrantIntegrityService` directly.
- Kept runtime code, templates, language files, tutorial assets, README, CHANGELOG, LICENSE, and manifest files intact.

### Preserved validated x7 behavior
- Wizard **Memorize Spell** and Warlock **Fiendish Resilience** are unchanged from the live-validated x7 implementation.

## 0.9.9x7 — Internal Test Build

### Fighter — Eldritch Knight: War Bond Manager
- Replaced the native **Bond with Weapon** Activity launch with a Character Builder **Manage War Bonds** interface while keeping the source-native Enchant Activity as the eligibility and enchantment authority. **Summon Weapon** and other War Bond Activities remain native.
- Added native-capacity bond slots, inventory weapon drag-and-drop, **Break Bond**, and native `uses.spent` reconciliation. The bond maximum is read from the feature rather than hardcoded.
- Added **Broken Bond** detection when native War Bond capacity remains spent but the previously bonded weapon no longer exists on the Actor. Broken capacity can be deliberately released or replaced by dropping a new eligible weapon into that slot.
- Added the same War Bond Manager launcher to Character Keeper on Short Rest without creating a second bond ledger or duplicate enchantment mechanic.

### Wizard — Memorize Spell
- Added the official Wizard **Memorize Spell** Short Rest maintenance path. The interface shows two independent scrollable lists: currently prepared ordinary level 1+ Wizard spells and ordinary unprepared level 1+ spells already in that Wizard spellbook.
- Requires a strict 1-for-1 swap. Cantrips, Always Prepared spells, and feature-granted prepared spells are excluded. The existing native spell Items are updated only after the authoritative Short Rest completes, preserving the total prepared count.

### Warlock — Fiendish Resilience
- Replaced the generic effect-choice presentation with a dedicated Character Keeper resistance selector on Short and Long Rest.
- The interface reads the source-native Fiendish Resilience Active Effects and enables exactly the selected resistance while disabling the other native choices. No parallel Character Builder resistance mechanic is created.

## 0.9.9x6 — Internal Test Build

### GM Party / Group control
- Added a **Party / Group** selector to **Character Builder Tool** using D&D5e's native Group Actors and native group membership. Character Builder does not create or persist a parallel Party roster.
- **All Characters** remains available as a fallback. If no native Groups exist, the Tool keeps the existing behavior and shows all non-draft character Actors.
- Selecting a native Group limits Level Up grants, XP distribution, Epic Boon grants, and GM-managed Short/Long Rest availability to character Actors that belong to that Group. NPC and vehicle members are ignored by Character Builder batch actions.
- Added **Open Group** beside the selector so the GM can edit membership through D&D5e's own Group sheet. No Primary Party setting is required.

### Managed Summons persistence
- Removed automatic Managed Actor deletion from the generic `deleteToken` hook. A GM deleting a Token manually, cleaning a Scene, or moving play between Scenes now removes only that Scene Token; the managed Actor remains available in `<FirstName> - Companions`.
- Managed Actors are still removed by explicit summon lifecycle paths: source-specific exclusive replacement/recast (including Find Familiar, Mage Hand, and Primal Companion) and confirmed concentration ending.
- Preserved the live-validated Find Familiar, Mage Hand, Summon Elemental, Primal Companion, ownership inheritance, companion folders, Concentration decision card, HP Token HUD integrity, Keeper spell filtering, and potion configuration behavior unchanged.

## 0.9.9x5 — Internal Test Build

### Managed Summons lifecycle
- Added a source-specific **Find Familiar** policy. A successful new Find Familiar summon now replaces all previous Character Builder-managed Find Familiar Tokens/Actors belonging to the same summoner, regardless of familiar form. The replacement key is the summoner/source policy, not the profile or Actor name.
- Added a source-specific **Mage Hand** policy so recasting Mage Hand no longer accumulates managed hands for the same summoner. Generic native summons remain non-exclusive by default.
- The first X5 recast also recognizes X4 generic managed Actors created from the same embedded source Item UUID, allowing existing Find Familiar/Mage Hand leftovers from X4 testing to be cleaned without name matching.
- Preserved the already live-validated Primal Companion, Summon Elemental, ownership inheritance, folder organization, concentration cleanup, and generic multi-summon behavior unchanged.

### Concentration Chat polish
- Kept the validated GM **Keep Concentration / Drop Concentration** behavior unchanged.
- Reworked only the decision card presentation to a readable parchment-style surface with explicit dark text and more compact, single-line action buttons.

## 0.9.9x4 — Internal Test Build

### Managed Summons
- Added a generic **Managed Summons Core** that runs after native D&D5e Summon Activities. Native placement, quantity, profiles, statistics, attacks, damage, and concentration remain system-owned.
- Each native summon invocation is tracked as one summon instance and may contain multiple managed Actors/Tokens. Generic summons are not treated as mutually exclusive.
- Managed summon Actors inherit ownership from the summoning Actor rather than only from the user who clicked the Activity.
- Added optional per-summoner Actor folders named `<FirstName> - Companions`.
- Refactored **Ranger — Primal Companion** into the first source policy for Managed Summons. It preserves the native finalized Actor snapshot, initializes current HP to the native maximum when needed, and remains an exclusive-companion policy without making exclusivity a global summon rule.
- Concentration-linked managed summons are cleaned only after D&D5e emits its confirmed concentration-end lifecycle.

### Concentration
- Final failed Concentration checks no longer call `Actor.endConcentration()` automatically. After all shared roll-resolution providers finish, Character Builder posts a Chat decision for GMs.
- Added **Keep Concentration** and **Drop Concentration** decisions. Only **Drop Concentration** calls native D&D5e concentration ending; **Keep Concentration** preserves the effect and any linked managed summons.
- The decision snapshots the concentration effects involved in the failed check so a later/new concentration is not accidentally removed by an old Chat card.

### Player Sheet Integrity
- Extended **Hit Point Fields** protection to the Token HUD. Protected players cannot manually edit an HP resource bar through the HUD, while native damage, healing, rests, Activities, automation, and GM edits remain available.

### Character Keeper
- Made the Long Rest spell-preparation search toolbar sticky while scrolling long spell lists.
- Added **All / Prepared** filtering and kept the Prepared filter synchronized with live checkbox changes.

### Healing Potions
- Made **Configure Assistance Rules** and **Configure Maximum-Healing Potions** non-modal configuration surfaces so GMs can browse Item Directory and Compendiums while dragging potion Items into the selector.
- Activity choice after an Item is dropped remains a focused modal selection when needed.

## 0.9.9x3 — Internal Test Build

- Rebased this build directly on the canonical/live-tested `0.9.9x1` package rather than carrying forward the failed `0.9.9x2` Primal Companion and duplicate-proficiency implementations.
- Compact **Character Keeper — Prepare Spells** into one functional header row: feature icon, `Prepare <Class> Spells`, prepared-count budget, and Confirm. Removed the redundant kicker/description and large explanatory Class Spell List block so Search and the spell list begin immediately below the header.
- Reworked the main **Character Builder Settings** flow so sections use the full available width rather than two independent vertical column stacks that could leave large dead areas. **Allow Casting Unprepared Spells** now exists only inside **Configure Integrity Rules**; the main settings screen retains the compact Integrity summary.
- Added the optional **Hit Point Fields** Sheet Integrity rule, disabled by default. When enabled, protected players cannot directly type/edit Current HP, Maximum HP, Temporary HP, or Temporary HP Maximum through the character sheet. GM edits and native damage/healing/rest/Activity updates remain untouched.
- Added **Ranger — Primal Companion** to Configure Assistance Rules. D&D5e remains authoritative for AC, Proficiency Bonus, Beast's Strike, damage, and maximum HP. After the native summon completes, Character Builder materializes the finalized synthetic Beast into a Ranger-specific linked Actor, SETS only that fresh Actor's current HP to the already-derived maximum when needed, inherits the Ranger's ownership, rebinds the placed Token without writing a partial ActorDelta, and removes only the previous companion belonging to that Ranger. Orphaned D&D5e auto-import summon templates are removed only when no scene Token references them.
- Added the opt-in **Homebrew — Healing Potion: Maximum Healing as Action** Assistance rule, disabled by default. Eligible Healing Potions retain their native Bonus Action Healing Activity and receive one Character Builder-managed Action Healing Activity whose numeric dice use Foundry's native `minN` modifier (`2d4 + 2` → `2d4min4 + 2`). This implementation is carried over from the live-validated behavior tested before the X3 rebase.
- Added **Configure Potions** inside Configure Assistance Rules. Official Healing Potions with reliable PHB/D&D5e source identity are recognized automatically. Third-party/homebrew consumables can be registered by drag-and-drop from World Items or Compendiums; when multiple compatible Healing Activities exist, the GM chooses the intended source Activity.
- Fixed Character Creation completeness for **duplicate deterministic Trait/proficiency grants** without assigning one source as the winner. Fixed grants are non-exclusive entitlements, and zero-option Trait choice rows are not counted as human choices. Thus Criminal Background and Rogue may both canonically grant Thieves' Tools while the Actor carries the mechanical proficiency once. Genuine non-empty choice pools remain mandatory and exclusive.
- Aligned the native Advancement navigation guard with the same semantics: fixed grants may be satisfied by the Actor's current mechanical state even when another source supplied it first, while real configured choice slots still require explicit resolution.
- No custom War Bond, Wizard Memorize Spell, Ranger Hunter maintenance, Bestial Fury/Exceptional Training automation, or workaround for the separately reported native `AdvancementManager._updatePosition` lifecycle error is included in this build.

## 0.9.9x1 — Internal Test Hotfix

- Added the visible **Manage Long Rest Spell Preparation with Character Keeper** world setting. It is enabled by default to preserve `0.9.9x` behavior. When enabled, Cleric/Druid/Paladin/Wizard Long Rest preparation remains in Character Keeper and direct player prepare/unprepare changes are blocked; GM edits and authorized Character Builder transactions remain allowed. Disabling it removes the Keeper preparation action and restores normal player preparation controls.
- Added an authoritative `preUpdateItem` preparation guard so alternate sheet paths and macros cannot bypass Keeper-managed preparation. The guard is intentionally independent from the Player Sheet Integrity master switch.
- Exposed **Allow Casting Unprepared Spells** directly in Character Builder Settings and kept it synchronized with Configure Integrity Rules. The three choices are **On**, **Out of Combat Only**, and **Off**. Internally the existing `0.9.9x` mode values are preserved for upgrade safety.
- Decoupled spell-casting permission from preparation editing. Turning Keeper spell preparation off restores manual player preparation even if the unprepared-casting policy is restrictive; the casting policy controls casting only.
- Preserved the Wizard **Ritual Adept** exception: with unprepared casting Off, a qualifying unprepared Wizard ritual from that Wizard's spellbook remains available outside combat as the slot-free ritual exception; it never bypasses combat.
- Refined the **Prepare Spells** Keeper layout: removed the duplicate prepared-spells subheader, moved the prepared-count budget beside the top Confirm button, and reduced the dead vertical gap before the spell list.
- Corrected the `0.9.9x1` internal and external `module.json` release URLs to target `v0.9.9x1`.

## 0.9.9x — Internal Test Build

- Added **Unprepared Spell Usage** to Player Character Sheet Integrity as an independent three-state policy: **Off**, **Combat Only**, or **Always**. The install/update default remains Off; **Restore Recommended** selects Combat Only.
- Added an authoritative `dnd5e.preUseActivity` guard for protected player-owned Actors. When the policy blocks an unprepared level 1+ class spell, the Activity is stopped before D&D5e opens its usage/upcast dialog, consumes a slot, or creates chat output, so sheet buttons, hotbar use, and macros share the same rule boundary.
- **Combat Only** permits the existing lenient out-of-combat workflow but blocks both use of unprepared spells and direct sheet preparation changes while the Actor is in a started Combat. **Always** blocks unprepared use everywhere and routes direct preparation changes to the class's rule-authorized preparation window.
- Preserved the Wizard **Ritual Adept** exception under Always: outside combat, an unprepared ritual-tagged Wizard spell that belongs to that Wizard's actual spellbook can be used as a slot-free, non-upcast ritual. Ritual Adept never bypasses the combat restriction, and a generic `ritual` casting method is not treated as permission by itself.
- Added **Long Rest Spell Preparation** to Character Keeper for **Cleric, Druid, Paladin, and Wizard**. Choices are staged before the rest and committed only after the authoritative native Long Rest completes; cancelling the native/Rest Recovery flow leaves the prepared list unchanged.
- Long Rest preparation is class-isolated for multiclass Actors. Cleric/Druid/Paladin use their own ordinary class spell pool, while Wizard uses only the level 1+ Wizard spells actually present in that Wizard's spellbook. Cantrips are excluded. Always Prepared and feature-granted spells are displayed as locked context and do not count against the ordinary prepared limit.
- Split **Spell Access Model** from **Spell Preparation Cadence**. Full-list access no longer implies Long Rest preparation: Ranger remains a full-list prepared caster for numeric limit/provenance purposes but its preparation cadence is Level Up, so it receives no Long Rest preparation action. Bard, Sorcerer, and Warlock likewise remain Level Up cadence.
- Corrected Wizard **Savant** handling in prepared-list classification: Savant spells are spellbook acquisitions, not feature-granted Always Prepared spells, so they remain legal Wizard preparation candidates and count against the normal Wizard prepared limit.
- The existing Prepared Spell Limit remains a separate numeric integrity rule from preparation timing. `0.9.9x` does not add Wizard Memorize Spell, custom War Bond handling, or new Ranger maintenance behavior.
- This `x` package is an internal test build. Public GitHub release URLs intentionally remain on the last public `0.9.9w` line until the next public release is approved.

## 0.9.9w3 — Internal Test Build

- Refined **Rest Decision Assistance spell-slot color coding** for compact/small-window readability without changing any recovery mechanics.
- Spell slots that are already available now render as empty, light-blue-tinted pips with no checkmark or interior glyph.
- Expended slots eligible for recovery now use a bold standalone `+` rather than a nested circle-plus icon, avoiding the visually cramped double-circle treatment.
- Selecting a recovery pip now fills the pip white and inverts the `+` to dark, making pending recovery choices immediately distinct from both existing slots and unselected recoverable slots.
- Arcane Recovery, Natural Recovery, multiclass reservation, budget validation, native tracker consumption, Rest Recovery handoff, and rollback behavior are unchanged from `0.9.9w2`.
- This `w3` package is an internal test build. Public GitHub release URLs intentionally remain on the last public `0.9.9w` line until the next lettered release is approved.

## 0.9.9w2 — Internal Test Build

- Added **Rest Decision Assistance** to Character Keeper for optional Short Rest choices that D&D5e does not fully resolve on its own. Only currently eligible decisions are shown, and multiple applicable actions can coexist in the same Short Rest.
- Added one shared spell-slot recovery engine for **Arcane Recovery** and Circle of the Land **Natural Recovery**. It reads the Actor's derived slot maximums, supports level 1–5 slots only, honors each feature's class-level budget, preserves each native use tracker, and prevents multiclass recovery choices from reserving the same missing slot twice.
- Arcane/Natural selections are prepared immediately before the authoritative Short Rest so **Rest Recovery 5e** sees the native use tracker as already spent and cannot apply the same feature twice. Cancelling an external rest restores the exact pre-rest spell-slot values and native tracker while retaining the staged Keeper choice for retry.
- Added **Sorcerous Restoration** as a staged Short Rest decision that invokes the source-native `Restore Sorcery Points` Activity only after the authoritative rest succeeds. Character Builder does not reproduce its formula or Font of Magic consumption.
- Added **Magical Cunning** as an immediate source-native shortcut to `Regain Pact Spell Slots`. It remains an independent feature use and is intentionally not rolled back if the player later cancels the Short Rest.
- Automatic D&D5e recoveries remain native and are not surfaced merely because a feature refreshes on a rest.
- Added a **Support the Creator** row directly to Foundry Game Settings, before Character Builder Settings, with a **Buy Me a Coffee** button. Promotional content is not added inside the functional Character Builder Settings application.
- This `w2` package is an internal test build. Public GitHub release URLs intentionally remain on the last public `0.9.9w` line until the next lettered release is approved.

## 0.9.9w1 — Internal Test Build

- Added automatic **Rest Recovery 5e** compatibility for Character Keeper. When Rest Recovery claims a Short or Long Rest asynchronously, Character Builder now waits for the authoritative `dnd5e.restCompleted` event instead of treating the immediate `false` return from `actor.initiateRest()` as a cancelled rest.
- Added Rest Recovery cancellation recovery. Closing the Rest Recovery workflow before completion returns control to the still-pending Character Keeper session without consuming the GM rest grant or applying staged Keeper choices. A successful external rest still runs exactly once.
- Added a generic rest execution handoff boundary so the default D&D5e path remains unchanged when Rest Recovery is not active. Compatibility is detected automatically; there is no Character Builder setting or required dependency.
- Added **Grant / Revoke Short Rest** and **Grant / Revoke Long Rest** semantics to Character Builder Tool. With mixed selected Actors, Grant normalizes the whole selection to available; once every selected Actor is granted, the same control becomes Revoke and removes the permission from all selected Actors.
- Added optional **Level Up Ready Sound** under Level Up Availability. A GM can select an audio file with Foundry's native File Picker and test it locally. The configured cue uses Foundry's Interface Sounds channel and fires only on the transition to Level Up-ready under the active policy: crossing the next XP threshold in XP mode or receiving a Level Up grant in Milestone mode.
- Reworked the Character Builder Settings layout into two independent vertical columns beneath the full-width global sections, removing large empty gaps caused by unequal fieldset heights while preserving the responsive single-column layout on smaller windows.
- This `w1` package is an internal test build. Public GitHub release URLs intentionally remain on the last public `0.9.9w` line until the next lettered release is approved.

## 0.9.9w

- Hardened the protected **Level Up** transaction lifecycle. A successful Milestone commit no longer forces a full Level Up context rebuild after the grant has been legitimately consumed, preventing the false post-commit “GM has not granted this Actor a Milestone Level Up” error.
- Reduced protected Level Up UI churn by suppressing intermediate Actor/Item renders during commit, coalescing final draft/grant cleanup, and refreshing the live Actor sheet only after the transaction completes. The existing Draft → live Actor replacement and rollback model remains unchanged.
- Stabilized GM-managed Short Rest / Long Rest controls so Character Builder tracks its own disabled state before clearing management metadata instead of misclassifying that state as an external lock.
- Fixed Sorcerer Metamagic description enrichment on Foundry VTT 14 by using `foundry.applications.ux.TextEditor.implementation`, eliminating repeated `TextEditorImplementation is not defined` fallback errors.
- Added a generic internal Actor-reference rebinding pass to Character Creation, Level Up materialization, and Character Validation. Only stale `Actor.<id>.Item.<id>[.Activity.<id>]` self-references whose embedded Item/Activity IDs are proven to exist on the current Actor are rebound; the Validator remains the safety net for legacy Actors.
- Added optional **Weapon Mastery Chat Assistance** on native D&D5e attack Activity cards. D&D5e remains authoritative for the originating Actor's mastery eligibility and for the mastery actually selected when multiple options are available.
- Weapon Mastery cards stay compact: the mastery name is a native content link to `CONFIG.DND5E.weaponMasteries[mastery].reference`, with no duplicated rules text. Vex, Sap, Nick, Push, and Slow are link-only assistance.
- Added deterministic **Graze Damage** assistance after a provable miss: the roll contains only the attack ability modifier and the weapon's native damage type.
- Added deterministic **Cleave Damage** assistance alongside the native Attack/Damage controls: it rolls the weapon's base damage package and weapon-owned magic/enchantment bonuses while omitting a positive ability modifier; a negative ability modifier remains. Target choice, distance/reach, hit adjudication, and once-per-turn enforcement remain native/manual table responsibilities.
- Added compact **Topple** DC assistance (`8 + proficiency bonus + attack ability modifier`) next to the official mastery link, without creating a save/prone automation subsystem.
- Weapon Mastery Assistance creates no persistent mastery state, target tracking, turn tracking, geometry validation, or Action Economy engine.

## 0.9.9v

- Hardened **Character Validator** naming. Every validation copy now uses the English `<Character Name> - Validated N` convention, including the first pass, and revalidating an existing validation copy advances the counter without stacking `Validated` or legacy `Revisado` suffixes.
- Made Trait/language validation semantically canonical instead of category-string-sensitive. Existing legal language choices such as `languages:exotic:infernal` now satisfy the same mechanical language entitlement even if another reconstruction path would group the language differently, preventing duplicate native Advancement choices and validation links.
- Hardened nested native spell-grant provenance. `advancementOrigin` remains the immediate ItemGrant while `advancementRoot` preserves a valid outer Advancement ancestor; the Validator no longer flattens a correct nested grant chain merely to normalize module metadata.
- Made `featureSpellOwners` identity structural rather than presentation-label based. Validator reconciliation of the same owner/Advancement can enrich missing metadata without creating a second owner or relabeling/re-stamping the proven acquisition solely because feature/category labels differ.
- Fixed multiclass ItemGrant summary ownership so advancing one class to class level N no longer re-stamps existing grants owned by a different class that happened to unlock at the same numeric class level. Actor-wide mandatory-grant integrity checking remains intact.
- Restored the native D&D5e **Currency Manager** on protected Player Character and container sheets. Direct currency fields remain read-only, while the injected control now opens D&D5e's own Currency Manager for authorized transfers instead of rendering as an unbound button under the global sheet lock.
- Preserved conservative Validator behavior, including legitimate deterministic stale self-reference rebinding. This patch does not add Weapon Mastery chat assistance and does not patch source-authored Clairvoyant Combatant or Hex (Powerful) mechanics.

## 0.9.9u

- **v2 validation hotfix:** corrected preparation-only Always Prepared ItemGrant redirection (first exposed by Oath of Devotion at Paladin 2 → 3). `Item5e.updateAdvancement()` now receives a properly nested Advancement payload instead of a flattened `"value.added"` key, with a migration-safe full-collection fallback using D&D5e's own `system.==advancement` replacement path if the deletion operator is not consumed. This applies generically to class/subclass preparation-only grants.
- Fixed Player Character Sheet Integrity incorrectly treating D&D5e Activity Usage dialogs as embedded Item sheets. Protected players can again choose legitimate runtime parameters such as spell **Cast at Level / Upcast**, Lay on Hands healing amount, scaling values, and native consumption choices while direct sheet/resource editing remains protected.
- Kept the integrity boundary UI-scoped: native D&D5e consumption/recovery and authorized programmatic changes from gameplay integrations remain allowed; only direct structural/counter manipulation on the protected sheet is blocked.
- Fixed native Always Prepared spell consolidation ledger cleanup. Redirecting an ItemGrant to an existing canonical spell now uses Foundry's explicit nested-key deletion semantics, preventing the removed duplicate Item ID from surviving in `Advancement.value.added`.
- Hardened Character Validation against merged-grant false positives. A missing Advancement Item ID backed by an exact `mergedItemGrants` receipt is recognized as an intentional consolidation and is no longer restored as a duplicate.
- Updated granted-spell provenance validation so an exact merge receipt satisfies the native Advancement link without forcing the canonical class-access spell to adopt the removed duplicate's `advancementOrigin` / `advancementRoot`. This avoids redundant ownership reconciliation on correctly consolidated spells such as Druid **Speak with Animals**.
- Weapon Mastery progression received a source-driven static audit only; no mastery rules were changed in this patch.

## 0.9.9t

- Fixed a hard Chromium/Foundry lock introduced by the mandatory-choice Advancement guard. The manager observer no longer re-writes its own `disabled` navigation state on every mutation, preventing an endless MutationObserver microtask loop while the native Advancement child flow is loading. Observer scope is narrowed back to the navigation state required by the readiness lifecycle.
- Replaced the Druid-specific Primal Order cantrip compensation with a **global additive cantrip entitlement model**. Raw class `Cantrips Known` ScaleValues remain the base entitlement, while selected features that add to `system.scale.<class>.cantrips-known` receive their own feature-owned cantrip acquisitions. This covers Primal Order: Magician and equivalent class options such as Cleric Divine Order: Thaumaturge without reducing normal class choices.
- Applied the additive cantrip model consistently to Character Creation, Level Up, and Character Validation. Druid 1 with Magician now projects two normal Druid cantrips plus one additional Magician cantrip.
- Hardened Character Validation spell reconciliation so one Spell document can satisfy normal class access, a native Advancement grant, Always Prepared state, and feature/provenance ownership at the same time. This prevents the Validator from restoring a second class copy merely because the canonical copy also carries a grant origin.
- Collapsed native spell grants that are mechanically correct but missing only Character Builder ownership metadata into one feature-level metadata warning/reconciliation instead of one structural error per spell.
- Extended the Native Advancement guard from **ready-to-render** to **ready + mandatory-choice complete** for determinable native choices. `Next`/`Complete` remain blocked for unresolved ItemChoice, Trait, multi-size, and Subclass steps while Previous/Restart stay available after loading. No option is auto-selected.
- Added optional **Temporary Transformation Actor Cleanup** automation. After a player completes the native D&D5e Revert/Cancel Transformation lifecycle, the active GM removes only temporary Actor documents proven by D&D5e transformation flags to belong to that chain. Original character Actors and source-form Actors are never inferred or deleted by name/type/folder.
- Preserved the live-validated granular Player Sheet Integrity and Prepared Spell Limit behavior; no new sheet-integrity architecture was introduced in this patch.

## 0.9.9s

- Reworked **Player Character Sheet Integrity** from an all-or-nothing lock into six GM-configurable protection packages while preserving the existing master switch and recommended protected behavior for upgraded worlds.
- Added **Configure Integrity Rules** with concise English descriptions for Character Data & Proficiencies, Inventory & Item Editing, Character Content & Progression, Resources & Spell Slots, Currency, and Prepared Spell Limit.
- Added targeted sheet guards so a GM may relax one package without silently disabling the others. Direct UI protections remain separate from native D&D5e consumption/recovery, Character Builder transactions, GM changes, Item Piles, and other authorized programmatic integrations.
- Added **Prepared Spell Limit** enforcement for daily-preparation classes. Players may prepare/unprepare normally but cannot exceed the canonical class limit; attempts beyond the limit show a warning. Always Prepared and feature-granted spells are excluded.
- When Prepared Spell Limit becomes active, excess ordinary prepared spells are automatically unprepared from highest spell level downward, removing bottom-most entries first within the same level.
- Removed ordinary daily prepared-count mismatch from Character Validation. Prepared-state overages are now sheet-state integrity, while structural spell grants, Always Prepared state, limited-list repertoire, Wizard spellbook entitlements, spell access, and provenance remain Validator responsibilities.
- Kept the 0.9.9r Native Advancement Readiness Gate and Advancement Completeness Gate unchanged.

## 0.9.9r

- Fixed Character Validator startup reliability: Actor embedded Items are materialized before `flatMap`, and the initial scan is scheduled only after the first Validation window frame is rendered. Scan failures now remain recoverable inside the open window.
- Added a global Native Advancement Readiness Gate for Character Builder-managed D&D5e Advancement windows. Navigation/commit controls cannot run while the current native child flow is still loading, preventing high-latency ItemChoice pools from being skipped before their options appear.
- Added a transaction-time Advancement Completeness Gate shared with Character Validation projection logic. Character Creation and Level Up block only newly introduced/progressively worsened proven choice deficits before touching the live Actor.
- Re-enabled the native D&D5e Currency Manager for protected player sheets and embedded containers while keeping direct currency fields read-only. Native Convert/Transfer workflows remain available without restoring structural sheet edit access.

## 0.9.9q

### Public stabilization release — Validator startup and protected player sheets

- Fixed Character Validation startup so the revised Actor copy is created and the Validator window opens immediately before the expensive audit begins. The first render no longer depends on `CharacterValidationService.scan()` completing successfully.
- Added an explicit **Scanning character...** state to the Validator shell. A failed audit now leaves the window open with the error visible and a **Retry Scan** action instead of silently producing only the revised Actor.
- The Validator launch now awaits the initial ApplicationV2 render, so first-render failures propagate through the existing launch error handler instead of becoming detached Promise rejections.
- Carries forward the protected-player sheet stabilization completed during the 0.9.9p P1 internal build: gameplay actions remain usable while structural Item editing/deletion, manual resource/quantity changes, external Actor-sheet drops, and player chat refunds remain blocked.
- No Character Builder creation, Level Up, roll-resolution, concentration, source-target rider, or Validator entitlement rules were changed for this startup fix.

## 0.9.9p

### P1 internal stabilization — protected player sheets

- Hardened **Player Character Sheet Integrity** without changing the module semantic version. Protected players now use the Actor sheet as a gameplay interface rather than a character editor.
- Forced protected Actor and embedded Item sheets into structural read-only rendering while retaining native gameplay controls for **Use / Cast**, **Prepare / Unprepare**, **Equip / Unequip**, **Attune / Unattune**, favorites, description expansion, and same-Actor manual drag sorting.
- Removed the native sheet edit-mode slider and native add/edit/delete/duplicate paths for protected players. Embedded Item sheets opened in view mode cannot be switched into edit mode.
- Blocked manual changes to spell-slot pips, Actor resource counters, currency, Item quantities, Item uses, Activity uses, recharge/charge controls, Heroic Inspiration, and direct Active Effect editing. Native D&D5e Activity consumption/recovery remains untouched.
- Blocked every external native Item drag/drop into the Actor sheet, including inventory/equipment/loot/spells/features. Same-Actor move/sort remains allowed. No global Item-create hook was added, so Item Piles and other programmatic/API inventory transfers remain compatible by design.
- Removed structural Item/Activity/ActiveEffect context-menu actions for protected players while preserving gameplay-state actions such as prepare, equip, attune, favorite, and break concentration.
- Removed the libWrapper wrappers around D&D5e `Activity.refund()`. Protected-player `Refund Resource` chat buttons are now hidden and capture-blocked at the chat-card UI layer, eliminating the package-identity libWrapper error while keeping GM refund behavior native.

### Character Validator mainline, Species Size choice, and Long Rest lifecycle

- Promoted the GM-only clone-first **Validate Character** workflow from internal validation builds into the main branch. Validation reads Character Builder history/source metadata and canonical D&D5e content but repairs only the revised Actor copy; it does not modify module settings, registries, compendiums, templates, creation rules, Level Up rules, or other Character Builder infrastructure.
- Added source-driven entitlement projection for structural links, deterministic grants, dependent Advancements, spell access/repertoire, prepared-list counts where the canonical class scale exposes them, spell ownership/provenance, Weapon Mastery, Fighting Style, Traits/proficiencies, legacy-origin review, and conservative duplicate/orphan handling. Unsupported or ambiguous state is reported for review rather than guessed.
- Reworked Trait reconciliation to reserve entitlements by **proficiency rank**. A skill can legitimately satisfy rank-1 proficiency and rank-2 Expertise at the same time; existing legal Actor state is reconciled before any new choice is offered. Character Builder choice badges are accepted as strong evidence for lost native ledgers.
- Fixed Trait token support for native `dr:*`, `di:*`, `dv:*`, and `ci:*` families, preventing false missing-resistance reports such as Tiefling `dr:fire`. Unknown Trait families are now non-destructive review findings instead of repair-time exceptions.
- Fixed specific weapon proficiency token decoding (`weapon:mar:handcrossbow` now maps to `handcrossbow`, never broad `mar`) and prevented validation from duplicating an equivalent existing Weapon Mastery maintenance badge.
- Tightened empty Spell placeholder detection so an accidental `New Spell` remains removable even if Foundry stamped only weak generic metadata such as `system.sourceItem = class:rogue`; non-empty/custom spells remain protected for GM review.
- Added a functional Close action to Character Validation and retained re-scan-after-repair behavior.
- Fixed Species Size handling generically: any native Size Advancement with multiple configured choices is forced through the interactive D&D5e choice flow, while single-size Species remain automatic. This is data-driven and not tied to Tiefling.
- Added conservative post-Long-Rest lifecycle maintenance. After the native Long Rest completes, Character Builder ends native concentration through `Actor.endConcentration()` and removes only Actor-level effects that are provably transient (finite duration, Character Builder duration lifecycle, explicit Long-Rest expiry, or orphaned concentration dependencies). Indefinite passive/source effects and persistent conditions/custom effects are preserved.
- Validation scope continues to exclude equipment, currency, ammunition, current HP, spent spell slots, and currently consumed resource amounts. HP validation, if added later, is limited to maximum/total plausibility.

## 0.9.9o

### Hex direct native-effect choice hotfix

- Replaced the unsuccessful Hex effect-tray bridge with a deterministic post-use choice that runs immediately after a Hex utility Activity containing the source-authored curse effects. The Character Builder no longer waits for D&D5e's `EffectApplicationElement` to appear in the Hex usage card.
- The Hex prompt presents the six Active Effects already authored on the owned Hex Item (`Hexed Strength`, Dexterity, Constitution, Intelligence, Wisdom, or Charisma) and applies the selected native effect to the single target recorded by D&D5e for that usage. No curse mechanics or `1d6` formula are recreated by the Character Builder.
- The selected effect is created with the live D&D5e concentration Active Effect as both `origin` and `flags.dnd5e.dependentOn`, preserving normal concentration cleanup. The v0.9.9n source-controller binding remains in place so the generic source-to-target rider can resolve Hex's own `Bonus Hex Damage` Activity afterward.
- The unusable Hex effect payload on the usage ChatMessage is cleared before the Character Builder choice is shown, avoiding a duplicate or dead native tray. `Curse New Creature` uses the same source-authored choice path because it declares the same Hex effects.
- Hunter's Mark is explicitly excluded from this direct-choice path and continues using the already validated native source-target behavior. Shared Roll Queue v3, delayed concentration resolution, Bardic Inspiration, Cutting Words, Resource Events, Player Sheet Integrity, and all other v0.9.9l/n behavior are unchanged.

## 0.9.9n

### Hex source-target binding attempt

- Added recognition for D&D5e target effects whose source shape is `ActiveEffect -> Item -> Actor`, and persisted an explicit source-controller binding when a Hex curse effect is actually created.
- Added concentration dependency repair when the selected Hex effect reaches `preCreateActiveEffect` through the Item-embedded Active Effect rather than through the caster's concentration.
- Live testing showed this downstream repair was insufficient because the failing Hex path never exposed the native effect application choice and therefore never created a target effect for the new hook to bind. Hunter's Mark and the previously validated concentration/roll-resolution behavior were not regressed.

## 0.9.9l

### Roll Queue v3 discovery-barrier ordering hotfix

- Fixed a protocol-v3 ordering race found during Item Creator integration review. Active `claim()` handles now block **provider execution**, not only terminal finalization, so asynchronously discovered providers from later phases cannot run before slower discovery in an earlier phase completes.
- The queue now treats claims as a true **discovery barrier**: providers may enqueue while claims are active, but execution begins only after the last active discovery claim is released or expires through the existing failsafe. No millisecond discovery delay was added.
- Reworked the drain to select and execute exactly **one live provider at a time**, re-sorting the remaining queue after every provider. A newly enqueued Character-phase provider can therefore still run before an already-waiting Item-phase provider when it is discovered while an earlier provider Promise is open.
- `release()` and claim failsafe expiry now wake providers waiting behind the discovery barrier. If a claim opens while a provider is already running, it cannot retroactively preempt that provider, but it pauses the queue before the next provider is selected.
- The public queue remains protocol `version: 3` because the documented v3 contract already required ordered claim/discovery behavior; v0.9.9k was a non-conforming implementation. v0.9.9l adds explicit API capabilities `discoveryBarrier` and `dynamicPriorityDrain` so external runtimes can distinguish the corrected implementation without checking Character Builder version strings.
- Updated the Roll Resolution Protocol and Item Creator handoff. Item Creator should require `queue.version >= 3` **and** `queue.capabilities.discoveryBarrier === true` before enabling v3 claim-based integration.
- Concentration lifecycle, Bardic Inspiration claim/release behavior, Cutting Words, Hex bridge, Hunter's Mark, Player Sheet Integrity, Resource Events, and frozen Full Details are otherwise unchanged from v0.9.9k.

## 0.9.9k

### Roll Queue v3, Concentration finalization, and native Hex application bridge

- Replaced the shared roll queue's timing-based provider-discovery assumption with protocol v3 **claim / enqueue / release** coordination. Providers that need asynchronous eligibility discovery can claim a roll synchronously before their first `await`, preventing terminal finalization until they either enqueue their provider or explicitly release the claim.
- `enqueue()` now publishes pending state automatically when necessary, so an Item-only provider can participate in the shared queue without depending on a Character Builder provider having already marked the roll.
- Concentration now opens a deferred lifecycle gate at D&D5e's `postConcentrationRollConfiguration` hook, before the Concentration D20Roll is evaluated. The old fixed 100 ms discovery grace period is removed entirely.
- The Concentration lifecycle requests finalization only after D&D5e reaches the native post-roll concentration stage, releases only its own lifecycle gate, and calls `Actor.endConcentration()` exclusively from the terminal finalized result. Character/Item discovery claims and queued providers therefore remain authoritative until their decisions complete.
- Character Builder's own Bardic Inspiration provider now follows the same protocol v3 rule: it claims synchronously before asynchronous source/effect discovery, then releases the discovery claim as soon as its Character-phase provider is registered or ruled out.
- When a provider changes `currentTotal` without explicitly returning an updated outcome, the queue refreshes its internal numeric outcome from the latest total/target while preserving attack critical/fumble semantics. Hidden outcome data remains internal and is never added to the public finalized snapshot.
- Cutting Words keeps the already-live-validated disposition workflow (Friendly target = final pending damage reduction; Hostile/Neutral target = latest eligible D20 adjustment). Its D20 mode continues reading the public finalized `currentTotal`, which now represents the true terminal Character/Item provider result when all runtimes participate in protocol v3.
- Replaced the unsuccessful post-created-message Hex tray patch with a native **effect-application bridge**. If the initial Hex usage omits its effect tray, Character Builder re-enters D&D5e through the source spell's existing no-consumption utility Activity, carries forward the original target/concentration/scaling context, and creates a normal native Effects card containing the six source-authored Hex choices. Character Builder neither chooses nor directly creates the curse effect.
- Once the GM applies one of the native `Hexed Strength/Dexterity/Constitution/Intelligence/Wisdom/Charisma` effects, the existing source-to-target rider engine remains responsible for attaching Hex's native `Bonus Hex Damage` Activity to attacks by that Hex's controller.
- Added `docs/ITEM-CREATOR-ROLL-QUEUE-HANDOFF.md` documenting the protocol v3 integration requirements for Item Creator, especially the synchronous claim requirement needed to keep Concentration open while an Item-origin Use/Keep decision is unresolved.
- Hunter's Mark, Cutting Words final-damage behavior, Player Sheet Integrity, Resource Consumption Events, Bane, Blade Ward, Always Prepared reconciliation, and subclass Full Details are otherwise unchanged. Full Details remains frozen.

## 0.9.9j

### Cutting Words finalized-roll handoff and native Hex effect tray reconciliation

- Cutting Words hostile/D20 assistance now reads the **latest finalized `currentTotal`** from the shared roll-resolution queue when available, instead of always using the ChatMessage's original base roll. Item-origin modifiers that participate in the shared queue therefore resolve first and Cutting Words subtracts from that already-resolved total without rerunning any provider.
- The shared queue now mirrors only a **public-safe finalized snapshot** (`originalTotal`, `currentTotal`, roll identity/type, finalized state) onto the originating ChatMessage. Hidden target/DC and success/failure data are never written to that public coordination flag.
- The Recent Roll Registry reconciles ChatMessage updates as well as creation, so a roll captured before Item Creator or another later-phase provider finishes is updated in place when the finalized total arrives on all clients. If no finalized snapshot exists, the original D&D5e roll total remains the fallback.
- Reformatted the Cutting Words D20 result card to show the target, roll category, resolved total, Bardic die reduction, and adjusted total on separate lines. It still never reports hit/miss, success/failure, AC, or DC.
- Added a surgical source-effect tray reconciliation for source-target rider adapters. If a declared native Activity has applicable Active Effects but its usage ChatMessage omitted the effect references, Character Builder restores those references and lets D&D5e's own `EffectApplicationElement` render/apply them.
- **Hex** therefore retains its native six-choice workflow (`Hexed Strength`, Dexterity, Constitution, Intelligence, Wisdom, Charisma): Character Builder does not choose or auto-apply a curse. Once the GM applies the selected native Hex effect, the existing source-to-target rider runtime can add the spell's native `Bonus Hex Damage`.
- Hunter's Mark source-target damage behavior, Cutting Words friendly/final-damage reduction, canonical Bardic Inspiration consumption, Resource Consumption Events, Player Sheet Integrity, and Full Details are otherwise unchanged.

## 0.9.9i

### Player-sheet integrity, source-target damage riders, Cutting Words, and resource events

- Added optional **Player Character Sheet Integrity**. When enabled, non-GM owners can still use the sheet and spend resources normally, but D&D5e's native/manual UI can no longer refill spell or Pact slots, restore Actor/Item/Activity uses, self-grant Heroic Inspiration, or use chat-card **Refund Resource**. GM changes and legitimate D&D5e recovery remain untouched.
- Native Actor-sheet creation/drop paths now block player-added structural character content (Class, Subclass, Species/Race, Background, Feat/Feature, and Spell) while leaving ordinary inventory Items available. Character Builder-authorized Advancement/transaction paths remain allowed.
- Added generic **Source-to-Target Damage Riders**. When an attacker's own source effect is active on the single selected target, Character Builder can append the source document's native Damage Activity to that same D&D5e damage process without modifying the weapon or Actor.
- Added **Hunter's Mark** as a source-target regression adapter. Its native `Bonus Mark Damage` Activity is appended automatically against the marked target; an owned **Foe Slayer** feature supplies its native improved damage Activity instead, so the d6-to-d10 progression remains source-authored.
- Added **Hex** as a second source-target regression adapter using the spell's native `Bonus Hex Damage` Activity. The rider is limited to the caster/controller attacking the target that bears that Hex effect.
- Added an ephemeral cross-client **Recent Roll Registry** built from public D&D5e ChatMessages for manual reaction assistance.
- Added **Cutting Words** assistance with no automatic result-sensitive popup. Targeting a hostile creature binds Cutting Words to that creature's latest eligible Attack Roll or Ability/Skill/Tool Check and publishes only the original total, Bardic die reduction, and adjusted total. AC, DC, Success, Failure, hit, and miss information are never added to player-facing output.
- Added the approved simplified Cutting Words damage workflow: targeting a friendly recipient binds to the latest pending Damage message; after D&D5e calculates resistance, vulnerability, immunity, and other native damage math, the Bardic die is subtracted from that final pending amount (minimum 0) in `dnd5e.preApplyDamage`, immediately before HP/temporary HP are updated. This intentionally favors deterministic Foundry behavior over pre-resistance mixed-damage distribution.
- Cutting Words continues to consume the **canonical Bardic Inspiration Item** through its native D&D5e consumption target. No duplicate or synchronized Cutting Words resource pool is introduced.
- Added the versioned **Resource Consumption Event** API (`Symbol.for("dnd5e.resource-events.v1")` / `api.resourceEvents`). It publishes the resource that D&D5e actually consumed plus the causing Item/Activity after native consumption completes. Cutting Words therefore reports a Bardic Inspiration consumption event even though a different Activity caused the spend.
- Resource consumption is intentionally distinct from effect/application semantics. A consumer can react to "Bardic Inspiration was spent" without treating Cutting Words as "Bardic Inspiration was granted to a target." Item-specific listeners remain the responsibility of their owning runtime.
- Source-target rider rolls are excluded from Great Weapon Fighting's weapon-die floor adjustment so a marked/hexed rider cannot accidentally inherit a weapon-only fighting-style transformation.
- **Full Details is unchanged from 0.9.9h.** No source-viewer template, resolver, or presentation behavior was modified.

## 0.9.9h

### Source-native subclass details and Milestone XP bookkeeping

- Reworked the subclass **Full Details** action into a source-native viewer. Character Builder resolves the original Subclass Item source, searches Journal packs from that same package, and prefers the exact JournalEntryPage whose linked Item matches the subclass source UUID. Identifier/name matching is used only as a fallback, preventing similarly named content from another package from being substituted.
- For D&D5e class/subclass Journal pages, the viewer reuses the native D&D5e page sheet context and `page-subclass-view` template inside a Character Builder window. Official source art, editorial description, progression table, and feature sections therefore remain authored and updated by the installed source rather than copied into the module.
- Sources without a dedicated subclass Journal page fall back to the source Item description instead of failing. The resolver is package-generic and is not limited to the Player's Handbook.
- Milestone **Grant Level Up** now keeps the Actor's numeric XP bookkeeping aligned with the granted target level. Character Builder reads D&D5e's own `CONFIG.DND5E.CHARACTER_EXP_LEVELS` table and sets XP to `max(current XP, minimum XP for the target level)`, so XP is never reduced.
- The XP bookkeeping lives in the shared Milestone grant service, so both individual GM grants and Character Builder Tool batch grants behave identically. Normal XP-mode progression and XP distribution are unchanged.
- No changes were made to Level Up acquisition/commit mechanics, Always Prepared ownership, Contextual Roll Modifiers, concentration lifecycle, save-gated effects, Character Keeper, or rest recovery.

## 0.9.9g

### Native save-gated effects and concentration hardening

- Fixed Concentration lifecycle finalization after live testing showed a failed save could leave concentration active. Concentration is no longer ended from an ordinary queue provider; the roll stays pending behind an inert lifecycle barrier and `Actor.endConcentration()` is called only from the shared queue's finalized snapshot.
- Added a short provider-discovery grace period so asynchronous Character Builder and Item-origin providers triggered by the same Concentration roll can join the batch before finalization. A later bonus can still rescue the save; an unrescued final failure ends native concentration.
- Hardened native Concentration request affinity. If a whispered concentration request belongs to a concentrating Actor but current target selection would make D&D5e roll a different non-concentrating Actor, Character Builder cancels the mismatched roll and reissues it for the request owner.
- Added a generic **Save-Gated Effect Application** compatibility layer that feeds D&D5e's own `EffectApplicationElement` instead of auto-applying hidden save failures. The GM remains the adjudicator and applies effects only to failed targets through the native Effects tray.
- Added Bane 2024 as the first save-gated regression adapter. If the owned spell already contains a populated native Bane Active Effect, Character Builder only repairs the Activity-to-effect reference so the GM tray appears and native mechanics remain authoritative. If the effect profile is missing/empty, a generic contextual fallback supplies `-1d4` to the affected Actor's attack rolls and saving throws.
- Effects applied from a concentrated usage card remain bound by D&D5e's native `flags.dnd5e.dependentOn` relationship. Ending the source concentration therefore removes only its dependent target effects; non-concentration effects are untouched.
- Preserved the v0.9.9f Blade Ward incoming `-1d4` behavior and did not alter Always Prepared, Circle of the Land, Pact of the Tome, rest recovery, Level Up subclass review, or GM-managed rest availability logic.

## 0.9.9f

### Contextual roll effects and concentration lifecycle

- Added a generic **Contextual Roll Modifiers** runtime. Active Effects can declaratively modify rolls based on whether the effect belongs to the roller or the current target; supported operations begin with formula modifiers plus advantage/disadvantage. Modifiers are ephemeral to the current native roll and are never persisted onto the attacker, weapon, or Actor statistics.
- Added the first official adapter for **Blade Ward 2024**. Casting the native spell materializes a lightweight contextual Active Effect on the caster with `Incoming Attack Roll: -1d4`. Attack rolls against that single selected target receive the penalty; rolls against other targets do not.
- Blade Ward's runtime effect is bound to the native D&D5e concentration Active Effect through `flags.dnd5e.dependentOn`. Recasts/replacements therefore follow the system's own concentration dependency lifecycle rather than a spell-name cleanup routine.
- Added generic **Concentration & Dependent Effects** assistance. Character Builder now resolves a failed native Concentration save at the end of the shared post-roll provider queue and calls `Actor.endConcentration()` only if the final total still fails. A Bardic Inspiration or later Item-origin bonus can therefore rescue the save before concentration is ended.
- Removed premature Character-phase finalization from Bardic Inspiration. The shared queue now remains pending through Item providers and lifecycle finalizers, then publishes its finalized result after all ordered providers complete. The canonical order remains D&D5e native → Character Builder → Item runtimes → lifecycle finalizer.
- Concentration-origin effects are normalized onto D&D5e's native dependency link when needed. This allows target effects such as **Bane** to disappear when their concentration anchor ends without generic Active Effect deletion. Effects without concentration are not touched.
- Exposed a reusable contextual-effects protocol/API for future Item Creator integration: `Symbol.for("dnd5e.contextual-roll-modifiers.v1")`, `api.contextualRollModifiers`, and `api.contextualEffects`. The runtime engine is generic; official spell knowledge lives only in declarative adapter data.
- The global hidden-outcome privacy rule remains in force: contextual math may use roll context internally but never authorizes player-facing AC/DC/Success/Failure leakage.
- Polished the Character Builder Tool footer so **Short Rest** and **Long Rest** grant buttons keep their narrower width while using the same 58px height as the Level Up/Epic Boon grant controls.
- No changes were made to Always Prepared ownership/reconciliation, Circle of the Land, Pact of the Tome, Short Rest homebrew recovery, or the v0.9.9d PHB compatibility fixes.

## 0.9.9e

### GM-managed rests, subclass review, and hidden-outcome post-roll privacy

- Added optional **GM-Managed Rest Availability**. When enabled, native Short Rest and Long Rest buttons remain visible on Player Character sheets but stay locked until the GM grants the corresponding rest from Character Builder Tool. Short and Long Rest grants are independent, per Actor, and one-use.
- Added compact **Short Rest** and **Long Rest** grant controls to Character Builder Tool. They act only on the GM-selected completed Player Characters and grant availability; they never execute a rest on behalf of a player. Available native sheet buttons glow until used.
- Rest gating is enforced both in the sheet UI and in D&D5e's pre-rest hooks. The actual rest remains the native D&D5e flow, followed by Character Keeper and any enabled post-rest assistance. A grant is consumed only after that complete flow succeeds; an interrupted post-native Keeper transaction keeps the grant available for recovery.
- Disabling GM-Managed Rest Availability returns the world to unrestricted native D&D5e rest behavior and clears Character Builder rest grants. The optional Half Long-Rest Recovery on Short Rest remains an independent setting and its recovery logic is unchanged.
- Added an explicit **subclass review** stage inside Level Up Class Progression. When native Advancement creates a new Subclass Item, Level Up remains on Class Progression instead of immediately advancing.
- The subclass review reorganizes the progression summary into a compact column and uses the remaining workspace for the selected subclass's native description, features granted at the current class level, and source-authored Advancement progression at later class levels. Players explicitly continue after reviewing the package.
- Reworked **Bardic Inspiration** assistance to avoid leaking hidden AC/DC outcomes. While a native Bardic Inspiration effect is available, the compact decision appears after every eligible attack roll, ability check, skill check, tool check, or saving throw rather than only after a detected failure.
- The player-facing Bardic Inspiration decision shows only the roll total, source Bard, die, and **Use / Keep** actions. It never displays AC, DC, Success, Failure, or any equivalent hidden-outcome cue. The decision is draggable and has no visual blur/backdrop, while remaining functionally modal so another action cannot be started before it is resolved.
- When Bardic Inspiration is used, the public result reports only the original total, bonus, and new total. A separate GM-only whisper carries the target/success result when D&D5e supplied enough information to determine it.
- The shared roll-resolution protocol still preserves internal `target` / `succeeded` data for provider coordination, but those fields are now explicitly private implementation data: a post-roll provider must not condition player-facing prompt visibility on a hidden success/failure result. Item Creator must adopt the same neutral-prompt policy in its own runtime; this release changes only the Character Builder side.
- No changes were made to Always Prepared ownership/reconciliation, Circle of the Land, Pact of the Tome, the Short Rest homebrew recovery algorithm, or the four PHB compatibility fixes validated in v0.9.9d.

## 0.9.9d

### PHB feature compatibility and focused runtime assistance

- Added an idempotent native-feature compatibility reconciliation for `Font of Inspiration`. When the feature is present, `Bardic Inspiration` is normalized to D&D5e 5.3.3's native `Short Rest → Recover All Uses` profile, so the native Short Rest restores all uses and the optional half-recovery homebrew no longer treats it as Long-Rest-only.
- Added the equivalent reconciliation for Light Domain `Improved Warding Flare`, changing `Warding Flare` to the native Short-Rest recover-all profile once the level-6 feature is present.
- Both recovery mutations run inside the Level Up Draft before commit and also perform a focused idempotent ready-time reconciliation, allowing existing Character Builder Actors that already own the trigger feature to be corrected without recreation. No spell ownership, Circle of the Land, Always Prepared, or resource-formula logic is changed.
- Added `Resourceful` to the protected post-Long-Rest lifecycle. After the native Long Rest completes, a Human with Resourceful is guaranteed Heroic Inspiration if it is not already present. The operation is idempotent and does not touch any other Actor resource.
- Extended the no-action Character Keeper path so automatic post-rest lifecycle rules can run transactionally even when the rest has no optional Keeper choices. Native rest recovery still executes first and exactly once.
- Added an optional granular Rules Automation Assistance rule for `Lay on Hands: Remove Poison`. After the official native Activity successfully consumes its 5-point Lay on Hands cost, Character Builder removes only the native `Poisoned` status from the single recorded target through `Actor.toggleStatusEffect`.
- Remove Poison target updates are owner/GM-authoritative. If the acting player cannot update the target Actor, the request is validated and delegated to the active GM through the module socket. No generic Active Effect deletion is performed.
- This patch is deliberately limited to the four live-confirmed gaps above. Existing Circle of the Land reconciliation, Always Prepared spell ownership, Short Rest homebrew recovery, Bardic Inspiration post-failure logic, and shared Item Creator roll-resolution integration remain otherwise unchanged.

## 0.9.9c

### Circle of the Land ownership and Long Rest state reconciliation

- Fixed Circle of the Land Level Up processing reapplying every already-unlocked Land spell on later Druid levels. Existing semantic Land owners are now left untouched; only newly unlocked or genuinely missing expected Land spells are processed.
- The durable Circle Land choice is no longer rewritten on every Level Up, preventing the same Land state from being presented as a new choice transaction repeatedly.
- Preserved the v0.9.9b ownership/reconciliation contract. `FeatureSpellOwnershipService` and `AlwaysPreparedSpellReconciliationService` are unchanged.
- Reworked the Character Keeper `Change Land` spell mutation into desired-state reconciliation. A compatible normal Druid acquisition is reused and promoted to Always Prepared; only spells without a normal Druid acquisition receive a dedicated Land spell Item.
- Leaving a Land removes only that Land owner. Normal Druid spells are preserved and return to their recorded prior preparation state; dedicated Land-only spells are removed when no other owner remains.
- Added a focused fallback for legacy Circle records whose repeated owner updates lost `previousPrepared`: during an explicit Change Land transaction, a normal Druid spell is never left invalidly Always Prepared after its Land owner is removed. A recorded reconciliation snapshot is preferred; otherwise the neutral full-list state is used.
- Character Keeper now reconciles Circle spell badges as current visual state. All previous Circle-of-the-Land spell badges are removed during a Land change and exactly one badge is projected onto each currently owned Land spell.
- History rebuilds now emit the durable Land-choice badge only for the transaction that actually established that Land, avoiding repeated `Land` badges across later Level Ups.
- Species/lineage spell acquisitions remain independent. Wood Elf Longstrider and Pass without Trace keep their own Always Prepared state, chosen lineage ability, 1/Long Rest free cast, and separate spell Item even when the class also has the same spell.
- Regression-tested the reported level-20 Druid Actor through Arid → Polar → Arid. Normal Druid copies were reused without duplication, Blight/Wall of Stone correctly lost and regained Always Prepared, dedicated Land cantrips were removed/recreated correctly, Circle badges stayed singular, and Wood Elf/Druid Longstrider remained two independent acquisitions.
- No migration scan is performed. Existing Actors are only reconciled when the player explicitly uses Change Land or proceeds through future Level Ups.

## 0.9.9b

### Generic native free-cast reconciliation hotfix

- Fixed Always Prepared augmentation detection against live D&D5e 5.3.3 Items. `system.activities` is an `ActivityCollection` at runtime, so the reconciliation service now enumerates it through its collection iterator instead of treating it as a plain object.
- The fix is generic for every native ItemGrant spell augmentation and contains no spell-name or feature-name exceptions. Divine Smite and Find Steed are regression cases, not production special cases.
- Preparation-only reconciliation remains unchanged; the correction affects only grants that carry an explicit native use pool / free-cast augmentation.
- Added an independent pre-commit audit for native augmenting grants. If the transaction still contains both the normal class spell and its Always Prepared use-pool grant, commit is rejected instead of silently delivering duplicate spells.
- Verified the complete merge path against the reported Paladin Actor structure: the canonical spell receives Always Prepared, the native use pool and forwarding Activities, the duplicate is removed, and the owning Advancement `value.added` is redirected to the canonical spell.
- Corrected the internal `MODULE_VERSION` constant to `0.9.9b`, restoring accurate transaction/history version reporting.
- Preserved the transaction-only/no-migration rule and made no changes to Character Keeper, rest management, Rules Automation Assistance, Bardic Inspiration, shared roll resolution, or Item Creator runtime files.

## 0.9.9a

### Always Prepared reconciliation hotfix and native spell augmentation

- Fixed the v0.9.9 merge comparison incorrectly treating embedded Active Effect `_stats` timestamps and other runtime metadata as mechanical differences. Preparation-only duplicates such as Protection from Evil and Good, Shield of Faith, Aid, and Zone of Truth can now reconcile when their actual spell mechanics match.
- Added a generic native ItemGrant augmentation path for Always Prepared grants that explicitly declare a free-use pool. This covers Paladin's Smite / Divine Smite and Faithful Steed / Find Steed without hard-coded spell names.
- The canonical spell keeps its original spell-slot Activities while receiving only the ItemGrant-declared Always Prepared state, use pool/recovery, and free-cast forwarding Activities. Spending the free use therefore does not remove normal spell-slot casting.
- Native ItemGrant ownership is now recovered from `featureSpellOwners` and the owning Advancement even when the native-created spell did not receive a Character Builder `itemGrantInstance` flag. The Advancement `value.added` entry is redirected to the canonical spell and remains valid for later integrity audits.
- Previous preparation state is read from the untouched source Actor when available, rather than from a Draft that native Advancement processing may already have changed. This preserves the true pre-grant state for ownership receipts and future reversibility.
- Reconciliation receipts were expanded to schema 2 for augmenting grants, recording the previous use pool, applied use pool, added forwarding Activity IDs, and any consumption targets added by the ItemGrant.
- Preserved the transaction-only/no-migration rule. Existing Actors are not scanned or repaired automatically.
- No Character Keeper, rest-management, Rules Automation Assistance, Bardic Inspiration, shared roll-resolution, or Item Creator runtime implementation files were changed.

## 0.9.9

### Character Creation and Level Up stabilization — Always Prepared spell reconciliation

- Began the 0.9.9 stabilization line for Character Creation and Level Up while preserving v0.9.8v as the rollback baseline.
- Added transaction-scoped reconciliation for a leveled class spell that is already present through normal class access and is newly granted as Always Prepared by a native Class, Subclass, or class-linked Feature.
- The Actor now keeps one canonical spell Item. Character Builder promotes it to Always Prepared, records both acquisition owners, redirects the native ItemGrant receipt, and removes only the redundant spell created during the active Draft transaction.
- Limited-list casters recover a normal spell selection when a previously selected spell becomes Always Prepared. The Level Up screen requires the released replacement choice before commit, excludes that same spell from the optional replacement channel, and the Review identifies why the choice was restored.
- Full-list casters retain one class spell document and receive only the Always Prepared state; no artificial extra prepared-spell choice is created.
- Paladin's Smite keeps its native Feature Item, free-cast Activity, use counter, and recovery. Only the redundant Divine Smite spell is reconciled, so the single spell remains usable with spell slots after the free cast is spent.
- Added `mergedItemGrants` receipts so native ItemGrant integrity recognizes the canonical shared spell without recreating the deleted duplicate.
- Added strict merge guards. Character Builder requires the same canonical source document and equivalent Activities/effects, and does not merge Item-origin spells, different classes or casting abilities, different casting methods, spell documents with their own uses/recovery, forward Activities, or Activity/item-use consumption.
- Reconciliation occurs inside the Draft before commit and validates both the canonical spell and the redirected native Advancement link. It does not scan or migrate existing Actors.
- Added a dedicated Review section and architecture documentation at `docs/ALWAYS-PREPARED-SPELL-RECONCILIATION.md`.
- No Character Keeper, rest-management, runtime resource, or Rules Automation Assistance implementation files were changed.

## 0.9.8v

### Structured post-roll finalization contract

- Upgraded the shared roll-resolution API to protocol v2 while retaining `Symbol.for("dnd5e.roll-resolution-queue.v1")` and the original `enqueue` interface for backward compatibility.
- Character Builder now marks every eligible failed D20 Test as pending before resolving Bardic Inspiration and always publishes a finalized structured result afterward.
- Finalization occurs when Bardic Inspiration is used, kept, unavailable, disabled, or cannot be resolved, preventing downstream Item Creator prompts from reading the stale native total.
- Added the hooks `dnd5e-character-builder.rollResolutionPending` and `dnd5e-character-builder.rollResolutionFinalized`.
- Added `markPending`, `finalize`, `getResolution`, and `waitForFinalized` to `game.modules.get("dnd5e-character-builder").api.rollResolutionQueue`.
- The finalized payload contains `rollKey`, `actorUuid`, `rollType`, `originalTotal`, `currentTotal`, `target`, `succeeded`, `finalized`, and normalized `adjustments`.
- Bardic Inspiration records `{ source: "Bardic Inspiration", bonus }` only when the player actually uses the die; choosing **Keep Inspiration** publishes the unchanged total with an empty adjustments list.
- Preserved the phase order D&D5e native → Character Builder → Item runtime. An `items`-phase provider now receives the finalized Character Builder context, allowing it to skip its prompt after a converted success or continue from the updated failed total.
- Added `docs/ROLL-RESOLUTION-PROTOCOL.md` as the cross-module integration contract.
- Preserved all v0.9.8u Bardic Inspiration behavior, effect-origin boundaries, and prior Character Builder functionality.

## 0.9.8u

### Native Bardic Inspiration post-failure assistance

- Added **Bard — Bardic Inspiration** to the granular Rules Automation Assistance list.
- Detects an active official 2024 Bardic Inspiration effect on the rolling Actor after a failed attack roll, ability check, skill check, tool check, or saving throw when the native roll contains a real target number.
- Resolves the inspiration die from the source Bard's native class scale, with the official Bard-level progression as a safe fallback: d6 at levels 1–4, d8 at 5–9, d10 at 10–14, and d12 at 15–20.
- Presents a protected foreground choice to use the die or preserve the effect for a later failed D20 Test. Declining does not alter the Actor.
- When accepted, rolls the source Bard's current die, reports the original total, inspiration result, final total, and success state in chat, then removes the recipient's native Bardic Inspiration effect.
- Does not spend the source Bard's resource a second time; the Bard's native feature use remains authoritative when the inspiration is granted.
- Restricts the runtime to native Bardic Inspiration feature effects and does not claim effects originating from Items, which remain the responsibility of the Item Creator runtime.
- Added player-owner arbitration, duplicate-roll protection, per-effect locks, and active-GM socket fallback for effect removal.
- Added the shared per-roll resolution protocol `dnd5e.roll-resolution-queue.v1`: Character Builder registers in the `character` phase before the reserved `items` phase, preventing competing post-roll prompts and passing the updated total to later providers.
- Preserved the v0.9.8t optional Short Rest homebrew and all previously validated creation, Level Up, Keeper, and assistance behavior.

## 0.9.8t

### Configurable homebrew Short Rest recovery and settings documentation

- Added the GM-only **Half Long-Rest Recovery on Short Rest** world setting. It is disabled by default, so existing worlds retain native D&D5e rest behavior until the GM explicitly enables the homebrew.
- After one native Short Rest completes, the optional layer restores half of each eligible Long-Rest-only reserve, rounded down and limited by the amount missing or spent. Supported reserves include normal Long-Rest spell slots, Actor resources, Item uses, and Activity uses.
- Excluded HP, Hit Dice, temporary HP, Death Saves, Exhaustion, spell preparation, effect expiry, consumable quantities, dawn/day recovery, Pact Magic, and resources already recovered by a native Short Rest.
- Added **Short Rest Homebrew Cooldown**, configurable from 0 to 10080 server-time minutes and defaulting to 5. The cooldown restricts only the additional homebrew recovery; the native Short Rest always completes normally.
- Added GM-authoritative socket execution, per-Actor locking, rest-session idempotency, persisted server timestamps, and duplicate-request protection for the homebrew layer.
- Added chat audit cards listing every recovered reserve, or reporting cooldown/no-resource outcomes.
- Ensured the optional recovery also runs for Actors that have no other Character Keeper rest action.
- Changed settings saving to conservatively merge with stored world settings, preventing new settings from erasing existing or future configuration fields.
- Added a complete settings reference at `docs/SETTINGS.md` and expanded inline descriptions for the new homebrew, its cooldown, and creation prompting.
- Preserved the validated v0.9.8s Level Up, temporary Actor socket, Weapon Mastery, Eldritch Knight, and Arcane Trickster behavior.

## 0.9.8s

### Protected temporary Actor socket hotfix

- Enabled the module socket namespace in the Foundry manifest with `"socket": true`, allowing player requests for protected Draft and Safety Backup creation or cleanup to reach the active GM client.
- Fixed the 15-second `The active GM did not complete the protected Character Builder Actor operation in time` failure that blocked player-initiated Level Up, Class Selection restart, commit preparation, and temporary Actor cleanup.
- Preserved the GM-authoritative validation model from v0.9.8r; players still do not need global Create Actor or Delete Actor permissions.
- Added package verification requiring `socket: true` in both the installable module manifest and the external release manifest.

## 0.9.8r

### GM-authoritative Draft lifecycle and third-caster Level Up fixes

- Added a closed, GM-authoritative temporary Actor service for Character Creation Drafts, Level Up Drafts, commit safety backups, reset/restart flows, and cleanup. Players no longer need the global Foundry permissions to create or delete Actors in order to use these Character Builder workflows.
- The active GM executes validated create/delete requests automatically through the module socket without confirmation prompts. Requests are restricted to known temporary Actor types, source-Actor ownership, provenance flags, transaction identity, and safety-lock checks; normal Actors cannot be deleted through this service.
- Fixed player-facing `lacks permission to delete Actor` errors after a successful Level Up and while restarting Class Selection. Completed transactions no longer fail or roll back merely because temporary cleanup needs GM authority.
- Corrected Eldritch Knight and Arcane Trickster spell-level progression: class levels 3–6 allow level 1 spells, 7–12 level 2, 13–18 level 3, and 19–20 level 4.
- Added a pre-commit guard that rejects newly selected third-caster spells above the legal spell level for the target class level.
- Expanded Arcane Trickster and Eldritch Knight spell ownership discovery across native `system.classIdentifier`, embedded `sourceItem` references, full Advancement UUID paths, source IDs, and Character Builder acquisition flags so optional spell replacement works for legacy and Builder-managed Actors.
- Preserved the v0.9.8q Advancement-integrity fix and the v0.9.8p granular Rules Automation Assistance controls.

## 0.9.8q

- Prevents rules-mode normalization from replacing complete live Class Advancement data.
- Preserves player choices such as Weapon Mastery, proficiencies, ItemGrant records, and ASI/Feat state across world reloads.
- Conservatively repairs missing Weapon Mastery `value.chosen` records when exact ownership can be recovered from Character Builder badges or an unambiguous single-class legacy state.
- Adds regression coverage for Advancement integrity and ambiguous multiclass mastery ownership.

All notable changes to Character Builder are documented here.

## 0.9.8p

### Granular Rules Automation Assistance and Foundry 14.365

- Replaced the long Rules Assistance settings block with a compact GM-only master switch, a short purpose statement, an enabled-rule count, and a **Configure Assistance Rules** button.
- Added a protected configuration window with independent toggles for Great Weapon Fighting, Thrown Weapon Fighting, Cleric Potent Spellcasting, Druid Potent Spellcasting, Wizard Empowered Evocation, Mage Armor Effect Application, and Agonizing Blast Native Binding.
- Turning the master switch off now pauses every assistance without erasing the per-rule choices. Re-enabling it restores the previously selected rule set.
- Added per-rule runtime gates so a GM can disable only the automation that overlaps with another module while leaving the remaining Character Builder assistance active.
- Moved Agonizing Blast Native Binding under the same master and per-rule controls. Existing native enchantments remain intact while the rule is paused, and reconciliation resumes when it is enabled again.
- Preserved existing world preferences during migration: worlds upgrading from earlier builds inherit every current individual rule as enabled while retaining the previous master-switch state.
- Updated the module manifest, README, release metadata, and module-page compatibility text for Foundry VTT 14.365 while retaining the existing minimum version and removing the unnecessary Foundry maximum declaration.

## 0.9.8o

### Rules Automation Assistance and Mage Armor

- Renamed the visible **Assist with Dice Automation** setting to **Rules Automation Assistance** while preserving the existing internal setting key and saved GM preference.
- Added the settings note that managed bindings and reconciliation are most reliable for characters created, leveled, and maintained through Character Builder and Character Keeper, while manually created Actors remain supported when their native data can be identified.
- Added automatic **Mage Armor** effect application after a successful native activity use. The service resolves one real target for the normal spell and Self for Armor of Shadows.
- Reused the Active Effect embedded in the source spell or feature, preserving the native `system.attributes.ac.calc = mage` calculation and duration instead of inventing a parallel AC formula.
- Added pre-use validation that blocks Mage Armor before resource consumption when the target is wearing equipped light, medium, or heavy body armor. Clothing, shields, and non-armor equipment remain eligible.
- Recasting Mage Armor refreshes the existing effect instead of stacking a duplicate. Equipping body armor while Mage Armor is active ends the effect; removing that armor does not restore the spell automatically.
- Added active-GM socket fallback so an owned caster can apply Mage Armor to another eligible Actor even when the casting player cannot directly update that target.
- Preserved the approved v0.9.8n Great Weapon Fighting, Versatile two-hand detection, Empowered Evocation, Potent Spellcasting, Thrown Weapon Fighting, and Agonizing Blast reconciliation behavior.
- Added regression coverage for Mage Armor target validation, native-effect creation, refresh without duplication, and termination when body armor is equipped.

## 0.9.8n

### Rules Assistance foundation

- Added the GM-controlled **Assist with Dice Automation** world setting. It is disabled by default and applies only to the approved deterministic mechanics in this initial test package.
- Added a silent, hook-based runtime rules engine that modifies only the current native D&D5e damage-roll configuration. It does not duplicate Items, weapons, Activities, buttons, chat commands, or persist altered formulas.
- Added **Great Weapon Fighting** support: eligible damage dice from a Melee weapon used with two hands receive a temporary minimum result of 3. Versatile weapons require the native Two-Handed attack mode.
- Added **Thrown Weapon Fighting** support: a temporary +2 damage bonus is applied only when a weapon with the Thrown property is actually used in a native Thrown attack mode.
- Added **Blessed Strikes: Potent Spellcasting** and **Elemental Fury: Potent Spellcasting** support for Character Builder-tagged Cleric and Druid cantrips, using the Actor's current Wisdom modifier.
- Added **Empowered Evocation** support. A confirmed cast of a Wizard Evocation spell creates a short-lived cast context, and the Actor's current Intelligence modifier is added to one damage roll from that cast.
- Added native **Agonizing Blast** binding reconciliation. Character Builder's existing Invocation-to-cantrip target now applies and maintains the official PHB `Make Agonizing` enchantment, including the native `, Agonizing` display suffix and `@abilities.cha.mod` damage bonus.
- Agonizing Blast reconciliation runs during Level Up preparation and commit, Character Creation commit, relevant Item/Effect changes, and an authoritative GM startup audit. Existing native applications are adopted instead of duplicated.
- Added ownership metadata for managed native enchantments so retargeting or removing an Invocation removes only the enchantment belonging to that Invocation instance.
- Added a small in-memory diagnostics API for GM/Keeper auditing and possible duplicate-automation warnings.
- Added regression coverage for the new formula transformer, native binding reconciliation, Great Weapon Fighting, Thrown Weapon Fighting, Potent Spellcasting, and cast-scoped Empowered Evocation.

## 0.9.8m

### Global parent-child modal stack security

- Restored a single global modal-stack coordinator for every Character Builder workflow that opens another Application, browser, picker, details sheet, or dialog.
- Only the top window in the stack can receive pointer input, focus, keyboard input, Enter, form submission, scrolling, or foreground priority; all parent and background Applications are made inert until the top window resolves or is cancelled.
- Native D&D5e detached Compendium Browsers opened by Advancement are detected without filtering or modifying their contents, covering Feats, Ability Score Improvement browsing, Spells, Items, Invocations, subclasses, and other native selectors.
- A Compendium Browser can no longer be left open while the underlying Advancement selects a different route or advances the Level Up transaction.
- Closing or cancelling a parent window closes any still-open protected descendants, preventing orphaned Browser and picker windows.
- The native Advancement guard now defers foreground priority to its active child Browser or dialog instead of raising the Advancement window above it.
- Applied the same parent-child protection to Starting Equipment Shop, Content Sources, the tutorial opened from Settings, Epic Boon browsing, document detail sheets, Character Creation, Level Up, Multiclass, and Character Keeper detail flows.
- Existing protected transaction confirmations remain authoritative and are not double-wrapped by the new stack coordinator.
- Preserved the v0.9.8l invalid generic Ability Score Improvement Item guard, global non-repeatable-option validation, v0.9.8k automatic Advancement settlement, slot-owned Ability Score arrays, and Restore Current Version Defaults.

## 0.9.8l

### Native Ability Score Improvement placeholder guard

- Restored the post-Advancement rejection for the generic `Ability Score Improvement` Item exposed by the native Feat Compendium Browser.
- The native D&D5e Advancement window and Compendium Browser remain completely untouched: no filtering, hiding, DOM manipulation, or monkeypatching is used.
- Selecting the generic Item now completes only on the temporary Level Up Draft, is detected by its native feat identity, and is rolled back to the pre-choice snapshot before any live Actor commit.
- The player receives an explicit explanation to use **Ability Score Improvement Feat** in the Advancement window so the native two-point Ability Score assignment step can run.
- The valid native ASI route remains available, as do ordinary Feats and explicitly repeatable options.
- Preserved the global non-repeatable Item/Feat validation, including source/identifier-based duplicate detection rather than name-only checks.
- Preserved the v0.9.8k automatic Advancement settlement, slot-owned Ability Score arrays, and **Restore Current Version Defaults**.

## 0.9.8k

### Automatic Advancement terminal settlement

- Fixed a client-wide deadlock when D&D5e 5.3.3 completed a fully automatic native Advancement without ever rendering an Advancement Application.
- `dnd5e.advancementManagerComplete` is now treated as the terminal lifecycle event only when no native manager window became connected.
- Automatic Species and other deterministic documents, including Orc and Dwarf, now finish post-processing, release the protected Advancement lane, re-enable Character Builder controls, and allow confirmation and progression without an F5 reload.
- Interactive Advancements continue to wait for the authoritative native window to close before the next operation can begin.
- Errors during automatic post-processing now release the guard and reservation path deterministically instead of leaving the client permanently busy.
- Preserved the approved slot-owned Standard, Custom, and rolled Array behavior and **Restore Current Version Defaults**.

## 0.9.8j

### Automatic native Advancement restoration

- Restored the generic D&D5e 5.3.3 automatic Advancement behavior for mandatory steps that require no player decision.
- Mandatory Item Grants, traits, proficiencies, spells, effects, and other deterministic results are applied directly to the Draft and continue into the Character Builder summary without opening a native Advancement window.
- The protected modal backdrop and Builder input lock now activate only after D&D5e actually renders an interactive Advancement application.
- Fully automatic Advancement processing no longer creates a modal ghost, leaves the Builder inert, or allows an Actor sheet rerender to become an unclosable foreground blocker.
- Interactive, optional, replacement, and player-choice Advancements continue to use the authoritative native D&D5e window with the existing single-flight and transactional protections.
- The correction is global for Species, Backgrounds, Classes, Subclasses, Multiclass, Feats, Level Up, and every other Character Builder workflow that invokes native Advancement.
- Preserved the v0.9.8i slot-owned Standard, Custom, and rolled Array behavior and the approved **Restore Current Version Defaults** maintenance tool.

## 0.9.8i

### Slot-owned Ability Score arrays

- Rebuilt Standard Array, Custom Array, and rolled-set assignment around one canonical list of six named slots (`slot 0` through `slot 5`) instead of six independent Ability ownership fields.
- Every slot now stores exactly one `assignedAbility`, making it structurally impossible for the same Array token to remain in Strength and another Ability at the same time.
- Selecting an occupied value moves that slot to the destination and immediately leaves its former Ability on `— Select —`.
- The destination's previous value is released back to the pool; values are never swapped automatically.
- `— Select —` remains a real control and clears any of the six Abilities directly.
- Custom and rolled arrays support repeated numeric results because slot identity is based on position, not score value.
- Added one-way migration from the previous `abilitySlotAssignments` Draft state while retaining a derived compatibility mirror.
- Serialized Array mutations per Draft and disabled the six selects during persistence so delayed events from an older render cannot apply later or overwrite the current choice.
- Rolled sets receive the same stable positional slot IDs and reset to six unassigned controls whenever a new set is selected or generated.

### Maintenance

- Retained the approved GM-only **Restore Current Version Defaults** tool and its protected `RESET` confirmation from v0.9.8h.

## 0.9.8h

### Ability Score array correction

- Standard Array, Custom Array, and rolled-set dropdowns treat `— Select —` as a real reversible choice.
- Selecting `— Select —` explicitly clears that Ability and returns its previous slot to the available pool.
- Moving an occupied slot to another Ability removes every stale reference to that slot and immediately resets the previous Ability to `— Select —`.
- Fixed the Draft persistence layer that previously merged removed Ability keys back into `abilitySlotAssignments`, causing Strength, Dexterity, or Constitution to reclaim a moved slot on the next render.
- `abilitySlotAssignments` and array-derived `baseAbilities` are now persisted as complete atomic snapshots rather than recursive partial merges.
- Array-slot ownership is normalized before rendering, repairing duplicated or interrupted Draft state without requiring an F5 reload.
- Equal numeric values in Custom or rolled arrays remain independent because uniqueness is enforced by slot ID rather than score value.
- Confirmation remains blocked until all six unique slots are assigned exactly once.

### Restore Current Version Defaults

- Added the GM-only **Restore Current Version Defaults** maintenance action to Character Builder Settings.
- The action restores only the module's world configuration to the defaults declared by the installed version, then refreshes dynamic content-source discovery.
- Actors, Items, levels, progress records, transactions, Drafts, progression ledgers, Scenes, and campaign data are never deleted or modified by this reset.
- The confirmation is protected as a true foreground modal and requires the GM to type `RESET` before **Reset Settings** becomes available.
- Added the optional **Also reset individual user preferences** choice for tutorial suppression and tutorial revision state.
- The separate **Show Splash Tutorial to Everyone Once** action remains independent and is not triggered by restoring defaults.

## 0.9.8g

### Reversible Character Creation stages

- Returning to a confirmed Character Creation step is now always a normal review action and never opens a warning.
- Attempting to change a confirmed Ability Score, Background, Species, Class, spell choice, starting-equipment choice, or Shop purchase now opens a protected confirmation before the stage is unlocked.
- Cancelling the confirmation preserves the Draft exactly as confirmed.
- Confirming the change unlocks only that stage; unrelated choices remain intact, while dependent spell/equipment state is invalidated through the existing transactional services when required.
- Confirming the edited stage locks it again and restores normal progression.

### Ability Score arrays

- Standard Array, Custom Array, and rolled-set selectors now keep every slot visible.
- Occupied values identify their current Ability, for example `15 — currently assigned to Strength`.
- Selecting an occupied value moves it to the new Ability, clears the previous Ability, and returns the destination's previous value to the available pool instead of silently swapping scores.
- The six-slot uniqueness validation remains mandatory before confirmation.

### Native Advancement concurrency

- Added single-flight protection to Ability Scores & Background, Species/Class, Spell Selection, and Starting Equipment confirmation operations.
- A guarded D&D5e Advancement operation now settles only after its native window closes, and sequential remove/add workflows reserve the native Advancement lane so another Builder flow cannot enter between them.
- Added a typed busy error, stale-guard recovery, and focus restoration to the already-active Advancement window.
- A rejected secondary operation no longer restores a snapshot that belongs to a different active transaction.

### Draft recovery

- Character Creation Draft lookup is now atomic within the client and protected by a short-lived Actor lock across clients.
- Reloading after Draft creation can recover and relink an orphaned Draft by `sourceActorId` instead of creating another Actor.
- Multiple preserved Drafts are never deleted silently; one is selected deterministically and the GM receives a diagnostic warning.
- Only one Character Builder window can be opened for the same Actor in one client.

## 0.9.8f

### Required libWrapper integration

- Added libWrapper 1.13.5.1 as a required module dependency using the official manifest URL.
- Moved the native AdvancementManager close-lifecycle interception into a centralized libWrapper `WRAPPER` registration.
- Removed the direct per-instance replacement of `manager.close`.
- Retained the official `closeApplicationV2` hook as an idempotent cleanup fallback.

### Cross-module compatibility hardening

- Fixed the reported `fnMapFind is not a function` failure by checking Arrays before any collection convenience method and removing reliance on external `.first()` implementations.
- Added safe collection helpers for Arrays, Sets, Maps, and Foundry Collections.
- Removed the second `.first()` dependency from identified Item lookup during Character Creation.
- Namespaced all Character Builder Handlebars helpers as `dnd5eCharacterBuilderEq`, `dnd5eCharacterBuilderGt`, `dnd5eCharacterBuilderAdd`, and `dnd5eCharacterBuilderConcat` so another module cannot silently provide incompatible generic helpers.
- Added the unique `dnd5e-character-builder` class to every module Application and used it for protected-window ownership lookup.
- Exposed the intentional API through the module namespace while preserving the previous beta alias for compatibility.

### Documentation

- Documented libWrapper as a required dependency and linked the official project.
- Added the compatibility-hardening policy and expanded conflict-report guidance.

## 0.9.8e

### Dynamic content sources

- Replaced the fixed Content Sources list with discovery of compatible active module, system, and world Item compendiums.
- Added a dedicated **Select Content Sources** window with search, enable/disable controls, source priority, rescan, package identity, and detected-content summaries.
- New packages such as Dungeon Master's Guide and third-party class/subclass modules can now be enabled without a hardcoded allowlist.
- Preserved separate logical entries for Player's Handbook 2024, SRD 5.2 Modern, and SRD 5.1 Legacy.

### Rules progression model

- Added a GM setting for **Modern D&D (2024 / SRD 5.2)** or **D&D 5th Edition (2014 / SRD 5.1)** progression.
- Modern mode moves native subclass ItemChoice Advancements authored at levels 1 or 2 to Class level 3.
- Legacy mode preserves the levels authored by the source Class/Subclass documents.
- Existing Class Items, creation Classes, and multiclass additions are normalized through native Advancement data rather than replacing the D&D5e Advancement workflow.

### Starting currency

- The configured GM bonus is now added to the Draft when character creation begins.
- Class and Background currency contributions are recalculated when those source documents or their equipment modes change.
- Starting currency no longer depends on entering the Shop or buying an item.
- Shop purchases remain a separate subtraction from the reconciled Draft budget, with existing checkout and rollback protections preserved.

## 0.9.8d

### Splash tutorial

- Moved `Don't Show Splash Tutorial` from browser-client storage to flags on each Foundry User.
- Users sharing the same browser now retain independent tutorial preferences.
- Moved the processed force-revision marker to each User as well.
- `Show Splash Tutorial to Everyone Once` now clears suppression directly for every User, including offline users, before triggering a new world revision.
- Preserved safe delayed opening while Character Creation, Level Up, Character Keeper, Shop, or a protected transaction is active.

### GitHub and module-page documentation

- Reorganized README as permanent user documentation instead of a version-by-version development log.
- Added a standalone changelog.
- Added public documentation images under `docs/images/` using the approved in-game tutorial assets.
- Added `docs/foundry-module-page.html`, ready to adapt for the Foundry module page.
- Changed the canonical GitHub release archive name to `dnd5e-character-builder.zip`.

## 0.9.8c

- Added multi-page first-run tutorials for Game Masters and players.
- Added contextual Wizard spellbook guidance.
- Added per-user tutorial controls and manual reopening.
- Added the GM one-shot tutorial trigger.
- Added safe opening delays around active Character Builder workflows.

## 0.9.8b

- Added true protected modal behavior to final Scribe Spell confirmation.
- Standardized automatic spell cards across Character Creation and Level Up.
- Reorganized Circle of the Land spell presentation.
- Restricted `Automatically Granted This Level` to the class/subclass being advanced.
- Simplified native automatic-progression cards.
- Fixed false multiclass conflicts between legitimate class-owned `Spellcasting` features.

## 0.9.8a

- Removed all filtering and interception from the native D&D5e Advancement browser.
- Added post-choice draft validation for Feat, ASI +2, and Epic Boon policy.
- Clarified that feats granting +1 remain Feats.
- Corrected read-only automatic spell-card rendering.
- Improved Circle of the Land spell-card readability.

## 0.9.8

- Established the frozen visual baseline planned for 1.0.
- Consolidated Character Creation, Level Up, Multiclass, Epic Boon, and Character Keeper workflows.

Earlier beta history is preserved in GitHub releases and project development records.
