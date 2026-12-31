# Character Builder 1.0.2 — Complete Manual

This manual describes every screen and setting. For a guided start, read the [README](https://github.com/hammer-PvP/DnD-5e-Character-Builder#readme).

## Character Keeper 2.0 — GM guide

### Configure the world

1. In **Game Settings → Configure Settings → D&D5e → Calendar Configuration**, enable the native calendar and select a valid calendar. Reload the world when required. Character Builder does not change these settings automatically.
2. In **Character Builder Settings**, enable **GM-Managed Rest Availability**. Set Short Rest Duration (60 minutes by default), Long Rest Duration (8 hours), and Start of Day (06:00).
3. Disable Rest Recovery 5e before using managed rests. The optional legacy adapter remains available for unrestricted rest workflows only.
4. Optionally enable Nutrition Management and/or Hydration Management. Both are off by default. Nutrition defaults to four grace days and one Exhaustion level per subsequent deprivation day; hydration defaults to zero grace days and one level per deprivation day.

### Grant and complete rests

- Open **Character Builder Tool**. Click Grant Short Rest or Grant Long Rest to open its own configuration window. Global Rest controls apply to all eligible completed Player Characters, including offline owners and characters without assigned users, independently of the working Group or character selection. An active native calendar is required even for Do Not Advance World Time.
- Short Rest: advance the configured duration or leave World Time unchanged. Long Rest: advance the configured duration, advance to the next configured start-of-day at or after the minimum rest duration, or leave World Time unchanged. Food Provided and Drinks Provided satisfy the corresponding survival need for the granted event.
- The active GM grants the rest and World Time advances once. Players or the GM complete the rest from their sheets (NPC rests remain native and unrestricted by CB); the native rest runs without further time advancement. Calendar-controlled daily recovery stays native; when manual daily recovery is enabled, a global event crossing a date boundary requests native daily recovery per Actor.
- For an individual administrative rest, use **Grant Short Rest** or **Grant Long Rest** in the GM character-sheet header controls. This does not advance time or require supplies; a calendar is not required. Revoke unused grants there. A pending Keeper session must first be resolved before an individual grant can be issued.
- A new global Short or Long Rest replaces all unused rest grants and unexecuted Keeper choices for each eligible character, including characters with no active player. Only the new rest is available; old grants do not accumulate. For example, if a retired character never claims Monday’s rest, Tuesday’s global rest still advances the world and replaces that character’s unused grant. Players with an expired Keeper window should close it and reopen the newly granted rest. No earlier recovery, inventory consumption or already applied choices are reversed.
- A character with an in-progress or safety-locked rest or transaction keeps its existing authorization and journal and is skipped for the new global event. The GM receives a warning identifying these characters; the rest of the party is not blocked. Inspect and resolve the protected session before granting that character another rest.
- If the calendar is disabled or changed, pending global grants are preserved until the original calendar is restored. For an incomplete global event, use **Resume Incomplete Global Rest**. An ambiguous clock write is not automatically repeated; inspect the planned endpoint before retrying. Do not rewind the clock to force a retry.

### Food, drinks and Exhaustion

Click the utensil icon in the existing character-sheet button grid (row 1, column 2) to open **Survival Status** at any time. Green means healthy, yellow means at risk, and red means deprivation beyond the grace period. Owners can view status; the active GM can click Adjust Survival Status, correct tracked days and levels independently, and save. Reset Deprivation Counters leaves Exhaustion intact; Reset All Survival Penalties removes only tracked survival levels. The projected total preserves other Exhaustion sources. Adjustments do not advance time or execute a rest. The button is hidden for excluded actors and when both survival systems are disabled.

During a managed global Long Rest, open **Food & Drinks** in the left-hand Available Actions list, then click **Select Food & Drinks**. The independent inventory explorer lists Food consumables, supports search and Food/Drinks/Selected filters, shows available servings and allows selecting multiple servings per item. Confirm Selection returns to a compact summary without consuming anything. Choose additional supplies even after both needs are satisfied. Unclassified Food is visible but satisfies neither need; unavailable or unsupported items show their reason. Native `nutritious` and `hydrating` properties determine satisfaction, with the existing structured ration/fresh-water fallbacks. GM-provided supplies require no inventory item. **Require Separate Food and Drink Servings** is off by default; one dual-purpose serving then satisfies both needs. If enabled, two servings (even from the same stack) may be assigned to the two needs; only enabled needs count.

If an enabled need remains unsatisfied, Continue Long Rest opens an explicit confirmation in the Food & Drinks action. Select **Continue Without Supplies** to proceed or Review Supplies to revise the selection. This is not an authorization gate. The native rest and Keeper changes run first; each confirmed serving is then consumed once. Supported unambiguous self-use Utility and Heal Activities use their native item-use consumption; ordinary effectless one-serving stacks are also supported. Eligibility is based on the native activity's effective Spell Slot requirement and deterministic consumption cost, not serialized `consumption.spellSlot` defaults. For example, Magical Berries from Goodberry can be used without changing that default. The activity must consume exactly one use of its own item without another nonzero resource cost. Ambiguous, linked, or interactive activities remain available for manual use outside the automatic rest flow, with a reason shown in the explorer. Foods created by spells or homebrew are classified by the same native Food properties, regardless of origin. Native healing uses the system's damage/healing roll and actor application; linked native effects use native effect application. Item Creator consumable blueprints are delegated to its active runtime through normal item-use hooks, not copied by CB. Stacking, duration and expiration remain the responsibility of the source runtime. Unsupported activities are not silently consumed. Buffs start at the actual post-rest use time (normally the global event's new time), not a retroactively rewritten clock.

The survival ledger records calendar days, not number of rests. A second rest on the same day does not add another daily penalty. Days skipped between tracked rests are provisionally counted as deprivation; the first recorded event establishes the ledger. Supplying the need resets its consecutive-day counter, not accumulated Exhaustion. For a survival-managed Long Rest, CB disables automatic native recovery and applies at most one eligible existing level of recovery through the native Exhaustion condition before calculating new penalties. Native malnourished/dehydrated effects independently block recovery. CB stores attribution in Actor flags and uses the native Exhaustion condition. It does not automatically add or remove those separate native condition effects. If total Exhaustion is reduced externally, tracked levels are reconciled conservatively (nutrition first, then hydration); the exact cause of an external adjustment is not knowable from the total alone.

Interrupted consumption or native rest with uncertain results is safety-locked rather than retried automatically. The GM must inspect the Actor, items and effects; inspect the backup if necessary. Close Character Keeper safely with Close or X; reopen the same granted rest. The active GM can choose Confirm Native Rest Completed after inspecting the Actor (then Apply Pending Changes), or Resolve Without Replay to consume the grant and close the session without applying further operations. The latter requires manual reconciliation of any partial choices, effects or supplies. Never acknowledge a native rest that did not complete.

### Optional DAS interoperability

DAS is not a dependency. Character Builder delegates its assigned rules when the DAS automation engine is operational, according to the selected automation tier and relevant settings. The installed DAS version is informational only; no specific DAS version is required by the compatibility layer. **Rules Automation Assistance** shows delegated CB checkboxes disabled and unchecked, marked Managed by DAS, without changing the stored CB preferences. When DAS is absent, inactive or its automation is paused, CB uses its saved preferences. Updating DAS does not by itself restore CB automation. Full automation delegates Mage Armor, Hunter’s Mark, Wild Shape restoration and summon lifecycle. Conditional exceptions remain for potion activities and non-Wild Shape transformation cleanup. The generic contextual framework remains available; the Blade Ward adapter is delegated. Test your content, automation tier and settings before campaign use.

**Set up both modules:** enable DAS if desired, choose its automation tier, and open Character Builder Settings → Rules Automation Assistance → Configure Assistance Rules to review which rules are marked Managed by DAS. There is no requirement to install DAS, and CB does not change its settings. When DAS is unavailable, use the same CB controls with the independent assistance preferences.

**Weapon Mastery:** acquire and replace masteries through CB’s creation, Level Up and Character Keeper flows. DAS Full executes combat mastery effects. Disable DAS **Combat → Weapons → Weapon Mastery: number and changes** when the compatibility warning appears. The DAS sheet tag may still open a mastery editor even with this setting off; do not use that editor to change CB-managed choices. Complete suppression of the competing DAS editor requires support on the DAS side.

**Wild Shape:** choose or replace known forms through CB. The base known-form count is read from the source scales. Eligible forms use the acquired Wild Shape transformation profiles and applicable subclass CR scale; linked subclass transformation activities, such as Circle Forms, can expand eligibility without granting more known forms. At Druid level 3 a Circle of the Moon character can learn a higher-CR form through the normal Long Rest replacement but does not receive extra forms solely from the subclass. At level 4 the two new known forms can use the expanded CR limit. Use the applicable native transformation activity (Circle Forms for expanded PHB transformations) to keep its original restrictions and effects. CB synchronizes committed form UUIDs to `flags.dnd5e-combat.forms` on the original Actor for DAS Full. Use DAS to transform into a known form and restore the character. Do not use DAS Add Form or other known-form editing controls on CB-managed characters; explicit external-management control on the DAS side is not yet available.

**Summons:** with DAS Full, DAS manages summon creation, ownership, permissions, folders, replacement and cleanup, including supported Primal Companion and Find Steed automation. CB retains its summon profile guard and fresh-only HP reconciliation. Existing summons are not deliberately healed. Beacon of Light retains healing propagation in CB. Polymorph and other non-Wild Shape cleanup are separate from delegated Wild Shape restoration.

**Delegated rules:** Full includes Great Weapon Fighting, Thrown Weapon Fighting, Cleric/Druid Potent Spellcasting, Empowered Evocation, Bardic Inspiration, Cutting Words, Mage Armor, Lay on Hands Remove Poison, Hex, Hunter’s Mark, Weapon Mastery combat assistance, ammunition and the summon/transformation responsibilities above. Concentration and dependent effect handling, compatible maximum-healing potion automation and the Blade Ward adapter follow the relevant coverage and settings. Hex and Hunter’s Mark have independent controls. Warlock cantrip native binding, Glancing Blows, Blind Skill & Tool Checks and optional Half Long-Rest Recovery on Short Rest remain CB responsibilities. For other rules, check the actual Managed by DAS indication in the Rules Assistance window.


This reference accompanies the root README user guide.

---

# Character Builder

**Character Builder** is a guided D&D 5e character creation, Level Up, multiclass, Epic Boon, and Character Keeper module for Foundry Virtual Tabletop 14 and D&D5e 6.x. It supports a Modern D&D progression policy and a source-authored 2014 progression policy.

It uses the official D&D5e documents and native Advancement system as its rules spine. Character Builder guides the choices, prepares them in drafts, validates the result, and commits the completed transaction to the live Actor.

<p align="center">
  <img src="../assets/tutorial/start-character.png" alt="Gold Character Builder launcher on a new character sheet" width="780">
</p>

## Compatibility

- Foundry VTT 14.367 or newer within v14 (verified for Foundry 14)
- D&D5e 6.0.0–6.1.999 (manifest verified: 6.1.1)
- Player's Handbook 2024 content package
- SRD 5.2 Modern
- SRD 5.1 Legacy and compatible 2014 compendiums through the Legacy progression mode
- Dynamically discovered third-party and world Item compendiums

## Installation

1. Back up the world. In Foundry Setup, open **Add-on Modules → Install Module**.
2. Paste the following manifest URL into **Manifest URL** and click **Install**.

   `https://github.com/hammer-PvP/DnD-5e-Character-Builder/releases/latest/download/module.json`

3. Install libWrapper if Foundry prompts you. Open your world and enable both **libWrapper** and **Character Builder (DnD 5e)** under **Manage Modules**.
4. Check the version in Manage Modules, then configure content sources and the rules for your campaign.

For a manual installation, stop Foundry and extract `dnd5e-character-builder.zip` into `Data/modules/dnd5e-character-builder/`. Check that the folder contains `module.json`, `scripts/`, `templates/` and `styles/` directly. Keep the previous installation outside the modules folder. To roll back, restore that folder and the matching world backup.

### Required dependency on libWrapper

Character Builder requires **libWrapper 1.13.5.1 or newer**. The dependency is declared in `module.json` with its official manifest URL, allowing Foundry to resolve and install it with Character Builder. A world cannot enable Character Builder while the required dependency is missing or inactive.

See the [official libWrapper project](https://github.com/ruipin/fvtt-lib-wrapper) for installation help.

libWrapper coordinates the module's required D&D5e method wrapper with other packages and provides conflict diagnostics to the Game Master. Character Builder does not directly replace Foundry or D&D5e prototype methods.

For GitHub releases, the canonical release assets are:

- `module.json`
- `dnd5e-character-builder.zip`

Enable **Character Builder (DnD 5e)** in the world after installation.

This file is the complete user manual shipped with the module.

## Quick Start — Game Master

1. Create or open a Player Character Actor.
2. Use the gold **Character Builder** button on an empty character sheet to begin guided creation.
3. Grant Level Ups individually from Actor controls or in groups through **Character Builder Tool**. When the world uses native D&D5e Group Actors, choose the desired Party / Group in the Tool to limit batch actions to that group.
4. Optionally enable **GM-Managed Rest Availability** and configure the native calendar. Grant global rests from the tool or individual rests from the GM sheet controls.
5. Configure content sources and campaign rules in **Character Builder Settings**.
6. Allow players to complete Level Ups and class maintenance from their own character sheets. Character Builder delegates protected Draft and safety-backup creation/cleanup to an active GM, so players do not need Foundry's global Create Actor or Delete Actor permissions for these workflows.

<p align="center">
  <img src="../assets/tutorial/grant-level-ups.png" alt="Character Builder Tool and Level Up grant controls" width="780">
</p>

## Quick Start — Player

1. Open the Player Character Actor assigned to you.
2. Click the gold button to create an empty character.
3. When the GM grants a Level Up, use the Level Up arrow on the character sheet.
4. During Short or Long Rests, complete any optional class actions shown by Character Keeper, or continue the rest without changing anything. If the world uses GM-Managed Rest Availability, the corresponding native rest button glows only after the GM grants that rest.
5. Wizards receive spellbook-management assistance for eligible scribing operations and, from Wizard level 5, a Short Rest **Memorize Spell** swap inside Character Keeper. Eldritch Knights can open **Manage War Bonds** through the native Bond with Weapon Activity, and Fiend Warlocks can choose **Fiendish Resilience** through Character Keeper.

<p align="center">
  <img src="../assets/tutorial/level-up-ready.png" alt="Level Up arrow available on a character sheet" width="780">
</p>

## In-Game Splash Tutorial

Character Builder includes a role-aware, multi-page tutorial that opens when each Foundry **User** first joins a world with the module active.

### Game Master guide

The GM tutorial covers:

- starting character creation from the gold sheet button;
- individual and batch Level Up grants;
- Character Keeper rest management;
- protected Actor transactions;
- content sources and module settings.

### Player guide

The player tutorial covers:

- starting an assigned empty character;
- recognizing a pending Level Up;
- optional Short and Long Rest management;
- Wizard spellbook tools when the user owns a Wizard Actor.

### Tutorial controls

Every user has an independent **Don't Show Splash Tutorial** preference stored on that Foundry User account. One user's choice does not affect another user, even when both accounts use the same browser.

The tutorial can be opened manually from:

**Settings → Character Builder Settings → Open Splash Tutorial**

Game Masters also receive **Show Splash Tutorial to Everyone Once**. This one-time action clears the suppression preference for every User and triggers the appropriate GM or player guide. Online users receive it when safe; offline users receive it the next time they log in.

## Guided Character Creation

Character creation includes:

- Character Name;
- **Ability Scores & Background**: base scores, Background and its bonus, assigned with + and − next to each eligible Ability;
- **Species**, and inside it **Origin Features**: every choice of the Background (left) and of the Species (right), such as skills, tools, languages, feats, lineages and their spells;
- **Class**, and inside it **Class Features**: every level 1 choice of the class (left) and what the class gives without a choice (right). A choice of the species or background that is still open appears here too, under its own name;
- Spell Selection;
- Starting Equipment and Shop;
- Review;
- protected Finish Character transaction.

The choices are drop-down lists in collapsible groups, read from the native Advancement data of the enabled sources. What an option asks opens below it: Pact of the Tome asks for its cantrips and rituals in Class Features, and so do the features that add a cantrip to the Cleric and the Druid. They stay in the plan until you continue; D&D5e then applies them to the draft, and no native Advancement window opens. An option that the character cannot take stays visible with the reason. A Background feat that requires a species checks the chosen one. Drafts from earlier versions keep ability scores, Background, Species and Class, and ask for their choices again.

Every list opens in the same way, in Character Builder, Character Keeper and the settings: a search field at the top and an icon for each option, with a short reason when an option is blocked. An option without an icon of its own shows the one of the feature that asks for the choice. Type to search, or use the arrow keys, **Enter** and **Escape**.

**The screen.** Character creation fills the area beside Foundry's sidebar and follows it when the sidebar opens, closes or changes size. It opens the chat tab when it opens. **Back** and **Continue to** are together at the top; the steps, the choices and the details start on the same line below them. In a narrow or low area, the details go below the choices, and the lists scroll. On a very large screen, everything grows together and stays in the center.

- **Details** shows the option under the mouse, or the one with the keyboard focus: the text of a background, species, class, feature or item, and the casting time, range, components and duration of a spell. Each text is read once while the window is open. Moving the mouse changes nothing in the draft. When the mouse leaves the options and the panel, the details of the chosen option come back.
- **See the Map** hides the window without closing it. **Back to Character Builder**, at the bottom of the screen, shows it again.
- **Window** and **Full Screen** switch between an ordinary window and the whole area. The layout is the same. The choice is kept for each person in each browser.
- At full size the window takes its place in front when it opens and stays there: a click on it does not cover a sheet, a roll prompt or a dialog that opened later. Windows that were already open stay behind it.

**Spell Selection** starts with cards about the spellcasting of the class, below one search field and a school filter that work on every list of the screen. The cards say: which spells go to the sheet, how many start prepared, and when they change. Clerics and Druids choose their prepared spells from the full list, and Wizards from the spells they put in the spellbook. When the class data does not say how the class prepares spells, only the chosen spells are added, one can be replaced when the class gains a level, and the screen says so.

Supported Ability Score methods include Point Buy, Standard Array, GM-defined Custom Array, rolled sets, and optional Manual entry. Standard, Custom, and rolled arrays use six positional slot tokens as a single source of truth. Selecting an occupied slot on another Ability moves it there and immediately returns the previous Ability to `— Select —`; the destination's former value is released rather than swapped. Every dropdown can also be cleared manually by selecting `— Select —`, and equal numeric results remain independent through unique positional slot IDs.

With **Manual** entry, type a score from 1 to 30 and press **Tab** or **Enter** to go to the next ability. A number outside the limits shows a warning and leaves the other scores as they are. The Background increase still stops at 20.

With **Roll** selected, each button in **Rolled Sets** shows its label and all six results in one row. If the GM allows more sets than fit, scroll horizontally through that row. Select a set and use the usual six Ability dropdowns.

You can review any confirmed stage and close the window to resume later. Changing a confirmed Background, Species or Class first shows what you keep and what you lose. The answers of the other sources stay, and spells and equipment return when they are still valid. A different Background or Class opens Starting Equipment again, and a different Class also opens Spell Selection. If a kept choice is no longer allowed, its stage opens for review. Changing only an ability score or one choice keeps everything else.

For starting packages, choose mundane equipment of the requested kind. A Holy Symbol offers Amulet, Emblem or Reliquary when available. If a saved choice becomes unavailable, reopen Starting Equipment, replace the affected choice and confirm. Fixed grants and Shop purchases are separate.

Character Creation Drafts are recovered by their source Actor after a reload. Character Builder also prevents multiple Builder windows for the same Actor and preserves duplicate Drafts for GM inspection instead of deleting potentially recoverable work.

At **Finish Character**, Character Builder also reconciles D&D5e 5.3.3 Tool-choice rollback residue. A Tool mapping newly materialized by a temporary TraitAdvancement choice and later reversed is removed only when the final Draft no longer references it, it did not exist before the transaction, and it contains only the default proficiency-0 structure. Pre-existing or customized Tool entries are restored/preserved rather than guessed from `value` alone.

### Saving and lost connections

A choice appears on the screen at once, and **Continue** saves the whole step. Closing the window also saves what is marked. Rolled Ability Scores, Hit Points and starting gold are saved as soon as they are rolled.

If the connection drops, the window returns to the last confirmed point and nothing stays half-saved. If the save fails, the window says so and stays on the same step. Choices marked after the last **Continue** may have to be marked again.

### Buying additional starting equipment

1. Choose Class and Background equipment, then open **Starting Equipment → Open Shop**. Shopping is optional. Class and Background packages keep their own source documents.
2. Use a category and the search field together. Click an item to inspect the document you will receive. The shop lists mundane gear, including tents, rope, rations, waterskins, tools, ammunition, spellcasting foci and seven adventuring packs.
3. Use **Add to Cart** and the quantity buttons to change the pending order. The number in parentheses after a name is the bundle size. For example, two purchases of **Arrows (20)** deliver 40 arrows. Two Explorer’s Packs produce separate containers with their own contents.
4. Choose **Checkout** to apply the order to the Draft. **Return to Equipment** keeps pending edits for review. If you change your order, check out again before confirming equipment. To return an item, reduce its quantity and check out the revised cart.

The shop looks for each eligible item in the enabled **Player’s Handbook (2024) → Equipment** compendium first. It falls back to **SRD 5.2 Modern → Equipment** for that item. If the PHB is unavailable, the SRD works on its own. The selected document supplies the icon, details, price and contents. Other compendiums, blueprints, magic items, healing potions and individual copies stored inside packs stay outside the shop. The shop keeps this order even if you move the SRD above the PHB in **Source Priority**.

Each weapon and each container enters the inventory as an item of its own, from the shop and from the starting packages. Ammunition and other supplies stay in one stack, and so do thrown weapons that are not Light, such as a set of Javelins.

If the shop is empty, ask the GM to check the two Equipment compendiums under **Configure Content Sources** and player access. You can still confirm your starting packages and keep the unspent gold. If an old cart contains a discontinued item or its price or bundle size changed, the shop flags the line. A completed purchase retains its original receipt. To submit a revised order, remove the flagged line and add the current offer if desired.

The Draft receives the GM bonus immediately, adds Class and Background currency as those documents are selected, and keeps that currency even when the player does not open or purchase from the Shop.


## Rules Progression Model

The GM chooses one world-level progression model:

- **Modern D&D (2024 / SRD 5.2):** subclass selection cannot occur before Class level 3. When an older Class document places its subclass choice at level 1 or 2, Character Builder moves that native ItemChoice Advancement to level 3. The native D&D5e workflow then delivers the subclass and all eligible subclass Advancements through level 3 together.
- **D&D 5th Edition (2014 / SRD 5.1):** preserves the levels authored in the selected Class and Subclass documents, including subclasses selected before level 3.

Character Builder changes only the Advancement schedule required by the selected policy. The actual selection and grants continue through the native D&D5e AdvancementManager.

## Level Up and Multiclass

Level Up fills the screen beside the chat, with the same layout and the same buttons as character creation: **Back** and **Continue to** at the top, the steps on the left, the choices in the middle and **Details** on the right. **See the Map** and **Window** work in the same way. **This level**, on the right, shows what you have chosen so far. On a small screen it goes below the steps.

The arrow on the sheet opens one window for each character. If the Level Up is already open, or hidden to show the map, the arrow brings it back as you left it.

The menu on the left shows only the steps that the new level has:

| Step | What you choose |
| --- | --- |
| **Class** | The class to advance, or a new class when multiclassing is allowed |
| **Class Progression** | Hit Points, the subclass, and the feat or the ability scores |
| **Class Features**, inside Class Progression | Skills, Expertise, masteries, fighting styles, maneuvers, runes, Eldritch Invocations, Metamagic, beast forms and their swaps, with everything that each of them asks |
| **Spells** | New cantrips and spells, prepared spells, cantrip and spell swaps, and the spellcasting ability of what your species gave you |
| **Review** | Everything that will change on the sheet, before **Commit Level Up** |

Each screen has one button, **Continue to** the next step. Its note says how many choices are left. The **Back** button and the menu return to an earlier step and keep what you marked. A choice is asked again only when an earlier change no longer allows it.

- **Hit Points.** Take the average, or roll when the GM allows it. A roll is locked: restarting the Level Up keeps the number.
- **Spell slots.** The bar below the Hit Points shows what changes at this level. With more than one spellcasting class, the shared slots can be higher than the spells that this class can learn. Pact Magic has its own slots.
- **Subclass.** The list is on the left. Beside it are the choices that it asks for, what it gives now and what comes later. Its text is in **Details**, where **Full Details** opens the page of the book when the module has one.
- **Feat or ability scores.** The ability increase of a feat is on the same screen, beside the list, and its text is in **Details**.
- **Spells.** Search by name and filter by spell level and school. **You gained** shows what came without a choice, with its origin. Clerics, Druids, Paladins and Rangers prepare from the class list, and Wizards from the spellbook. Bards, Sorcerers and Warlocks learn spells that are always ready.
- **Empty places.** If you can still prepare spells, a message says so, and you can continue anyway.
- **What an option asks opens below it.** Agonizing Blast asks for its cantrip, Pact of the Tome for its cantrips and rituals, Blessed Warrior for its cantrips and Fey-Touched for its spell, all in the place where you choose them.
- **Your Invocations**, at the top of Class Features, lists the Invocations that you have, with the cantrip that each one improves. **Change cantrip** takes the same Invocation again for another cantrip. That is the one Invocation swap of the level.
- **Learn Now.** The cantrip of an Invocation can be one that you do not have yet, when the level gives a new cantrip. It comes marked in Spells.
- **An improved cantrip that leaves.** When you swap a cantrip that Agonizing Blast, Repelling Blast or Eldritch Spear improves, a field below the swap asks for the new one. The same happens when you swap Pact of the Tome. Without a cantrip that fits, the Invocation stays without a target, and you can choose one at a later level. That does not use the Invocation swap.

An Invocation with choices of its own, such as *Lessons of the First Ones*, asks for them below it. A D&D5e window opens only for a kind of choice that Character Builder does not know.

Spell slots gained with the level enter ready to use, and spent slots stay spent. Hit Points, slots, coins and Experience Points that change on the sheet while the Level Up is open are kept.

For **Weapon Mastery**, search by name and combine Melee or Ranged with Simple or Martial. Select a weapon again to remove it. Clear resets the filters and keeps your choices.

In **Class Features** and **Spells**, type part of a name in the search field beside a choice count. Each cantrip, spell, Savant, feature, target and **Known Wild Shape Forms** list has its own search. Expand **Show automatic spells** to search those entries. Searches ignore capitalization and accents. Lists with more than one spell level or school also have a filter for each. Clear the field to see the full list and restore collapsed spell levels.

For example, search for **Wolf**, check it, then search for **Cat**. Wolf still counts toward your selection even when hidden. Clearing the search shows both choices. Wild Shape keeps its CR groups and source labels, and previously known spells stay unavailable where the rules require it.

The Level Up flow loads the Actor's current classes, features, spells, feats, equipment, proficiencies, historical choices, and managed ownership data.

When the world uses **Milestone** Level Ups, a GM grant also updates the Actor's numeric XP bookkeeping to at least the D&D5e threshold for the granted target level. Existing XP above that threshold is preserved. This does not change XP-mode progression; it only keeps Milestone characters ready for a later switch to XP tracking.

It supports:

- advancing an existing class;
- adding a new class when multiclassing is allowed;
- class-level and total-character-level rules;
- native D&D5e Advancements, answered on Character Builder's own screens;
- Hit Point advancement with locked roll protection;
- subclass choices with an explicit native-document review step before continuing;
- feature and spell replacements;
- class-owned and feature-owned spells;
- final review and protected commit.

### Compare classes before committing

In **Level Up → Class → Add Multiclass**, select the card of an eligible class. Its text opens in **Details**, and nothing is saved yet: select another card to change it. If Warcraft identities are available, use the buttons at the top of the class list to compare them with the base class. When you are ready, choose **Confirm**, at the top of the screen, with the name of the class shown. For a class that the character already has, choose **Advance** on its card. A locked Hit Die roll stays locked when you restart class selection.

### Warcraft identities and spells

Enable the Warcraft module and the relevant packs in **D&D5e Content Sources**. A Wizard can learn an eligible Mage spell without changing identity. The same principle applies to Cleric and Priest, Ranger and Hunter, Fighter and Warrior, and Barbarian and Shaman. The character still needs the appropriate spellcasting feature, spell level and acquisition method. A class name alone grants no subclass features.

| Exclusive spell list | Required progression |
| --- | --- |
| Death Knight | Paladin with Oath of the Ebon Blade |
| Demon Hunter | Ranger with the Demon Hunter subclass |
| Evoker | Sorcerer with Draconic Sorcery and the Warcraft Evoker identity |

A Wizard specializing in Evocation does not qualify for Warcraft Evoker spells. Species and feature grants follow their own sources. For example, a Paladin without the Death Knight progression cannot select Death Grip as an ordinary class spell.

With the Warcraft spell source active, check the Wizard list for Create Food and Water, Flame Strike and Heroes’ Feast. Check the Cleric list for Mind Sliver, Blur, Levitate, Haste, Summon Undead, Dominate Person and Dominate Monster. The spell document must be available in an enabled pack. Each spell appears once, subject to the usual rules for learning or preparing it.

### Summoning a Death Knight's steed

At Paladin level 5, open the **Find Steed** spell granted by Warcraft **Faithful Steed**. Choose **Summon Undead Steed** to spend a spell slot, or **Summon Undead Steed (free casting)** to use the feature's free casting. The regular and Undead versions draw on the same free use. The original steed choices remain available. If an existing Death Knight lacks the Undead choice, ask the active GM to scan the sheet under **Fixes & Migrations**.

### Phantyr feats with their own choices

**Ancestralidade Compartilhada** and **Arquiconjurador** are completed inside Character Builder, in **Class Features** during Level Up. When a Background grants Ancestralidade Compartilhada, the choice appears in **Origin Features**. The options come from the installed Phantyr module. The choices are saved on the draft and reach the character with the final commit. If another Species no longer allows the chosen trait, the choice opens again. A character that already has the feat without a completed choice is asked for it at the next Level Up.

The prepared spells that **Arquiconjurador** adds are chosen in **Spells** when the feat is taken, and again when the proficiency bonus increases on a level of the chosen class. If the increase comes from a level of another class, or the character already had the feat before this version, prepare the remaining spells on the character sheet.

### Classes with their own casting resource

Some classes cast with a resource instead of spell slots, such as the Xamã with *Essência espiritual*. When the character has no other spellcasting class, the spells from its species, Background and feats use the same resource, and keep their free use. This is set when character creation or Level Up finishes. A spell of a higher level than the resource reaches keeps asking for a spell slot until the class gets there. If the character later gains a class with spell slots, these spells use the slots again.

Some spells of these classes have an option in their own data, **Allow Scaling**, that makes D&D5e ask for a spell slot. Character Builder turns it off on the character when creation or Level Up finishes, so they are no longer shown as unavailable, and turns it on again if the character gains spell slots. The source spell does not change.

### Class choices with an optional swap

Some class and subclass features let the player swap one earlier choice when the class gains a level: a **Fighting Style**, a **maneuver**, an Ebon Blade **rune**, an Alquimista das Sombras **mixture**, or the Xamã's cantrips and **Legado ancestral** spells. During Level Up these swaps appear in **Class Features**, or in **Spells** when they swap a spell, with the current choice on the left and the new one on the right. Leave both sides blank to keep what you have. A swap with only one side filled blocks the confirmation, and the screen says what is missing.

When the same feature also gives new options at that level, such as the maneuvers of a Fighter at levels 3, 7, 10 and 15, they are chosen on the same screen. Options come from the enabled sources, and one with an unmet prerequisite stays visible with its reason.

### Prepared spells on Level Up

**Spells** offers every free place of the prepared list at the new class level. Spells that are already prepared stay prepared, and Always Prepared spells take no place. A character above the limit keeps every spell and gains no place.

- **Cleric, Druid, Paladin, Ranger** and classes with their own casting resource prepare from the class list, and a **Wizard** from the spellbook, including the spells added on the same screen. Places may stay empty: the button **Continue to Review** says how many are left, and the player chooses **Keep choosing** or **Continue anyway**. Character Keeper can fill them at a Long Rest.
- **Bard, Sorcerer, Warlock** and the spellcasting subclasses learn their spells now, already prepared, so every place has to be filled.

### Cantrip swaps

**Swap Cantrips** in **Spells** is the only place for every optional cantrip swap of a level. Each row names what allows it: the class, a subclass such as Eldritch Knight, or a feature such as Blessed Warrior or Druidic Warrior. The swap is read from the data of the feature, or from its text when the data does not have it.

**Magic Initiate** lets the character replace one of the spells of the feat at every new level, a cantrip or the level 1 spell, with another of the same level from the same list. The swap appears in **Spells**. The new spell keeps the ability and the free use of the feat.

When the cantrip that leaves is the target of **Agonizing Blast**, **Repelling Blast** or **Eldritch Spear**, a field for each of those Invocations appears below the swap. It lists the eligible Warlock cantrips, including one chosen in the same Level Up. If there is no other eligible cantrip, a notice says so and the swap can still be confirmed: the Invocation stays known without a target, and the field returns on each later Warlock level. A cantrip that the player enchanted with the Invocation's own activity counts as its target. On the sheet, the **Target** badge of the Invocation names the cantrip that it improves now, or says **Missing Target**.

### Spells that the character already knows

A cantrip or spell from another source can be chosen again, and the option says **Already known** with the origin. The two copies stay apart, each with its own spellcasting ability. The copy of a feat such as Fey-Touched keeps its free use. The same source never gives the same spell twice. Two classes prepare their spells separately, as the multiclass rules say.

When the text of a feat ties its spells to the ability that it increases, Character Builder fills in the spellcasting ability and does not ask. Any other feat, feature or lineage asks once, and later levels use the same answer. A lineage asks with the species, also when its data names the ability only for the spells of a later level, and a spell whose data leaves the ability out uses that answer. If Level Up still has to ask, the question is in **Spells** and names the spell. Spells that were already on the sheet are not changed.

### Subclass and its details

The subclass has one screen, inside **Class Progression**. The list of the enabled sources is on the left. Beside it are the text of the selected subclass, the choices that it asks for, what it gives at this level, and **What comes later**, with the features of the next levels. The button **Continue to** opens the next step.

The **Full Details** button resolves the subclass's original content package and displays its dedicated source Journal page inside a Character Builder viewer when the source provides one. D&D5e's native subclass Journal rendering remains authoritative, including source art, editorial text, progression tables, and feature descriptions. Character Builder does not copy the book page into the module; it reads the active source at runtime. If no dedicated Journal page exists, Full Details falls back to the source Item description.

### Feat and ASI +2 policy

The module distinguishes:

- **Feat:** every feat except the generic two-point Ability Score Improvement option, including feats that grant +1 to an Ability Score;
- **ASI +2:** only the generic Ability Score Improvement option that grants two points;
- **Epic Boon:** its own configured category. The GM can waive the level for a gift, with **Only for Eligible Characters**.

Class Progression offers only what the GM's feat settings allow, and Character Builder checks the completed choice on the draft again. Its source priority applies to these lists. Independently opened Compendium Browsers keep their normal behavior.


### Always Prepared spell ownership

Character Builder treats an Always Prepared grant as an additional ownership state of a spell, not as permission to leave two mechanically identical spell Items on the Actor.

During a new Character Creation or Level Up transaction, when a native Class, Subclass, or class-linked Feature grants a leveled spell that the same class already supplies through normal spell access, Character Builder keeps one canonical spell, promotes it to **Always Prepared**, preserves every acquisition owner, and redirects the native ItemGrant record to that canonical document. The Review still reports the feature that granted the spell.

For limited-list casters, a normally selected spell that becomes Always Prepared releases its former selection and the player must choose a replacement before committing the Level Up. Full-list casters receive the preparation-state change without an artificial extra choice.

**Paladin's Smite** remains a separate native Feature, while its native ItemGrant enriches the single canonical **Divine Smite** spell with Always Prepared status, the 1/Long Rest free-cast pool, and the forwarding Activities created by D&D5e. The original spell-slot Activities remain intact, so after the free cast is spent the same Divine Smite can still consume normal spell slots. A Paladin who becomes a **Death Knight** loses this Feature and its free cast. Divine Smite returns to the class list as an ordinary spell, prepared only if it was prepared before the Feature and its place is still open.

The merge is intentionally conservative. It requires the same canonical spell source and mechanically equivalent base Activities/effects. Non-mechanical metadata such as embedded-document timestamps is ignored. A native ItemGrant may contribute a use pool and free-cast forwarding Activities only when those additions are explicitly declared by that same ItemGrant; arbitrary spell modifications are still rejected. Spells from Items, different classes, casting abilities, or casting methods remain separate. Reconciliation is limited to the active Draft transaction and does not migrate existing Actors.

## Character Validation

Game Masters can right-click a Player Character in the Actor Directory and choose **Validate Character**. The tool always creates a revised copy first (`<Name> - Validated 1`, then `Validated 2`, `Validated 3`, and so on) and never modifies the original Actor. Revalidating a validation copy keeps the original character name and advances the validation number instead of stacking suffixes.

Character Validator is a secondary integrity and migration safety net, not a required completion step for Character Builder. A healthy character created and progressed entirely through Character Builder should normally require no Validator repairs; findings on such a character should be treated as evidence to audit the owning primary workflow rather than as a reason to rely on post-processing.

The Validator treats Character Builder data as read-only evidence: it may consult source snapshots, progression rules, choice badges, history, provenance, and canonical enabled sources, but it does not edit Character Builder settings, compendiums, registries, templates, or runtime rules. Repairs are limited to the revised Actor and are classified as deterministic restore, metadata/state reconciliation, guided native choice replay, or review-only when provenance is ambiguous.

Current validation includes structural Activity/Active Effect links, missing deterministic Advancement Items, stale copied Actor references, dependent Advancement completion, class/subclass grants, Weapon Mastery, Fighting Style, spell access/repertoire and grant ownership, malformed empty Spell placeholders, and source-accounted Traits such as skills, Expertise, saves, languages, tools, weapon/armor training, damage resistances/immunities/vulnerabilities, and condition immunities. For Tools specifically, the Validator also checks final Advancement/source references before offering a safe repair for an unreferenced default proficiency-0 mapping; customized ambiguous entries are preserved for review. Equipment, money, ammunition quantities, current HP, spent spell slots, and spent resource amounts are intentionally outside validation scope.

## Character Keeper and Rest Management

After a successful native **Long Rest**, Character Keeper ends any remaining native concentration and performs a conservative transient-effect cleanup. Finite-duration/runtime effects are removed, while indefinite passive/source-derived effects and persistent conditions/custom effects are preserved unless their own data explicitly says they expire on a Long Rest.


Character Keeper opens before a Short or Long Rest only when the Actor has an optional supported action for that rest.

Examples include:

- rule-timed prepared-spell review at a Long Rest;
- Weapon Mastery maintenance;
- Circle of the Land changes;
- Replace Cantrip;
- Pact of the Tome and Warlock maintenance;
- Wild Shape form management;
- Spell Mastery changes;
- other class-specific routines supported by the current release.

The player may perform a change or continue the rest without changing anything. Normal D&D5e recovery, spell slots, uses, dice, effects, and runtime Activities remain the responsibility of the D&D5e system. Character Keeper only stages preparation or maintenance choices at a rules-authorized window and commits them after the authoritative rest succeeds.

### Long Rest Spell Preparation

Character Keeper offers **Prepare <Class> Spells** at a Long Rest for the full-refresh classes **Cleric, Druid, and Wizard**. A class with its own casting resource and a prepared list, such as the Xamã, uses the same action, unless its text allows only one change. Paladin and Ranger use the separate **Replace <Class> Spell** one-for-one Long Rest action. While one of them has open places in its prepared list, the action is **Prepare <Class> Spells** instead: it fills those places and replaces at most one spell that is already prepared. The world setting **Manage Long Rest Spell Preparation with Character Keeper** is enabled by default. While enabled, players make those ordinary preparation changes through Character Keeper; direct sheet preparation also remains subject to the Player Sheet Integrity preparation-authority rule. GM and authorized Character Builder transactions remain unrestricted. The staged change is written to the Actor only after the native Long Rest actually completes. Cancelling D&D5e or Rest Recovery before completion leaves the live prepared list unchanged.

Each class is isolated on a multiclass Actor. Cleric, Druid, Paladin, and Ranger review their own ordinary class spell Items; Wizard reviews only level 1+ Wizard spells actually present in that Wizard's spellbook. Cantrips are outside this interface. Always Prepared and other feature-granted spells are shown as locked context and do not count against the ordinary prepared-spell limit. Wizard Savant acquisitions remain ordinary spellbook spells and therefore remain valid preparation candidates.

Character Builder reads both from the spellcasting feature of each class: whether it receives its whole list, and when a prepared spell can be changed. A class whose text it cannot read works like a Bard and shows a notice. The GM can choose another rule per class under **Prepared Spells by Class** in the settings. A class that registers its own spell progression with a prepared list, such as the Xamã, changes its spells after a Long Rest.

Spell access and preparation timing are separate policies. **Paladin** and **Ranger** keep the full-list access model but have their own preparation cadence: creation selects the initial ordinary prepared list, a Level Up fills the free places, and a Long Rest offers an optional **Replace <Class> Spell** action that swaps exactly one ordinary prepared spell for one ordinary unprepared spell. Always Prepared class/subclass spells remain outside that ordinary limit and cannot be removed by the replacement transaction. Bard, Sorcerer, and Warlock keep their Level Up acquisition/preparation cadence and are protected from arbitrary direct prepared-state edits. Wizard **Memorize Spell** remains its own Short Rest maintenance action: at Wizard level 5+, Character Keeper allows exactly one ordinary prepared level 1+ Wizard spell to be swapped for one other ordinary level 1+ spell already present in that Wizard spellbook. Cantrips and Always Prepared/feature-granted spells are excluded, and the total prepared count does not change.


### Runtime Feature Maintenance

Character Builder uses source-native D&D5e Items, Activities, Active Effects, and resource counters as the mechanical source of truth while supplying focused maintenance interfaces where the native lifecycle is incomplete or easy to mismanage.

- **Fighter — Eldritch Knight: War Bond.** Using the native **Bond with Weapon** Activity opens **Manage War Bonds** instead of the incomplete native chat-only maintenance loop. The manager reads the feature's native bond capacity, uses the native Enchant Activity to validate and apply eligible weapon bonds, allows bonds to be broken, and reconciles `uses.spent`. If a use remains spent after its bonded weapon is no longer present, the corresponding slot is shown as **Broken Bond** so the player can replace or release it deliberately. **Summon Weapon** remains fully native. The same manager is available from Character Keeper on a Short Rest.
- **Wizard — Memorize Spell.** On a Short Rest, eligible Wizards receive two scrollable spell lists: ordinary prepared Wizard spells and ordinary unprepared level 1+ spells already in that spellbook. Confirming requires one selection from each side and applies a strict 1-for-1 prepared-state swap after the native Short Rest completes.
- **Warlock — Fiend Patron: Fiendish Resilience.** On a Short or Long Rest, Character Keeper presents the damage-resistance choices from the Active Effects already embedded in the source-native feature Item. Confirming leaves exactly the selected native resistance Effect enabled and disables the other Fiendish Resilience choices.

### Rest Decision Assistance

For Short Rests, Character Keeper also surfaces optional decisions that are easy to miss but should not become a second rest engine. The action list is eligibility-driven: if a character has more than one supported decision, all applicable actions appear together; automatic recovery that needs no player decision is not duplicated.

- **Arcane Recovery** and Circle of the Land **Natural Recovery** share one spell-slot selection interface. It reads the Actor's actual derived level 1–5 spell-slot maximums, enforces the feature's combined-level budget, and consumes the native Item/Activity use tracker rather than creating a Character Builder resource.
- **Sorcerous Restoration** stages the player's intent and, only after the authoritative Short Rest succeeds, invokes the native **Restore Sorcery Points** Activity. D&D5e remains responsible for the formula and Font of Magic consumption.
- Use **Magical Cunning** directly from the Warlock sheet when you want to perform the rite. The normal Short Rest restores Pact Magic through D&D5e.
- **Features that end a Short Rest.** A feature with a native **End of Short Rest** activation that gives something back, such as *Recuperação Espiritual* when its module supplies one, is offered when it has a use available and something was spent. The player uses it or keeps it. The feature's own activity runs after the Short Rest succeeds. Phantyr 1.4.0 does not have this activation, so nothing is offered there.

### GM Party / Group filtering

**Character Builder Tool** uses D&D5e's native **Group** Actors rather than maintaining a second Character Builder Party roster. When one or more Groups exist, the Tool shows a **Party / Group** selector with **All Characters** plus one entry for every native Group. Selecting a Group restricts Character Builder batch operations to character-type members of that Group; NPCs and vehicles in the Group are ignored.

The same filter applies to batch Level Up grants, XP distribution and Epic Boon grants; global rest grants ignore this filter. **Open Group** opens D&D5e's native Group sheet so the GM can add or remove members using the system's normal workflow. Character Builder does not require or change D&D5e's **Primary Party** setting. If the world has no Group Actors, the Tool simply keeps its previous behavior and lists all non-draft character Actors.

### Optional GM-Managed Rest Availability

See **Character Keeper 2.0 — GM guide** above for global and individual rest grants, calendar prerequisites and survival management.

### Optional Player Character Sheet Integrity

The GM may enable **Player Character Sheet Integrity** to make protected Player Character sheets safer without forcing every table into the same restrictions. It is disabled by default. The Settings screen provides **Configure Integrity Rules**, where the GM can enable or disable six broad structural protection packages independently: **Character Data & Proficiencies**, **Inventory & Item Editing**, **Character Content & Progression**, **Resources & Spell Slots**, **Currency**, and **Prepared Spell Limit**. Turning the master switch off pauses the protections without erasing the individual choices.

A separate **Allow Casting Unprepared Spells** policy is visible directly in Character Builder Settings and in Configure Integrity Rules. It controls casting only; it does not decide whether the player may edit the prepared list:

- **On:** Character Builder allows ordinary level 1+ unprepared spells to be cast normally.
- **Out of Combat Only:** unprepared spells may be cast outside combat, but a started Combat requires the spell to be prepared.
- **Off:** ordinary level 1+ unprepared spells cannot be cast inside or outside combat.

This casting policy requires the Player Character Sheet Integrity master switch. Preparation editing is governed separately by **Manage Long Rest Spell Preparation with Character Keeper**. Therefore a GM can disable Keeper preparation to restore manual sheet preparation while still choosing any unprepared-casting policy.

The authoritative usage check runs at D&D5e's pre-Activity boundary, before the normal usage/upcast dialog and before slot/resource consumption. This means sheet controls, hotbar use, and macros cannot bypass the selected policy while normal Activity configuration for a legal spell remains untouched. With casting set to **Off**, Wizard **Ritual Adept** preserves its rules exception outside combat: an unprepared ritual-tagged Wizard spell in that Wizard's spellbook is allowed as the slot-free, non-upcast ritual exception. The exception never applies in combat and a spell merely having a `ritual` casting method is not enough to bypass the policy.

The **Prepared Spell Limit** package remains a separate numeric integrity rule. When activated, excess ordinary prepared spells are automatically unprepared from the highest spell level downward; ties are removed from the bottom of the current ordering first. Always Prepared and feature-granted spells are excluded. A legal attempt to prepare beyond the class limit is rejected until another ordinary spell is unprepared. Full-list access, spellbook access, limited repertoire, and the timing at which a class may change preparation are deliberately modeled as separate concerns.

With protections enabled, players can still **Use / Cast** legal Items and Activities, **Equip / Unequip**, **Attune / Unattune**, favorite entries, expand descriptions, break their own concentration through the native D&D5e control, and manually reorder Items/spells already on the same Actor. Native D&D5e consumption, rest recovery, Currency Manager Convert/Transfer, and Item Piles/API inventory transfers remain available. Structural restrictions remain UI-path based rather than a global Document-update/create/delete block, while Allow Casting Unprepared Spells intentionally uses the D&D5e Activity hook as its gameplay authority. GM actions and authorized Character Builder/Level Up transactions remain outside the player guard.


### Optional Rest Recovery 5e compatibility

The legacy adapter is supported only when GM-Managed Rest Availability is disabled. Disable Rest Recovery before using managed rests; the native D&D5e rest handles recovery.

### Optional Half Long-Rest Recovery on Short Rest

The GM may enable an optional homebrew rule named **Half Long-Rest Recovery on Short Rest**. It is disabled by default, so installing or updating Character Builder does not change any campaign's rest rules.

After one native Short Rest completes, the optional layer restores `floor(maximum / 2)` of each eligible Long-Rest-only reserve, limited by the amount currently missing or spent. Normal spell slots, Long-Rest-only Actor resources, Item uses, and Activity uses can qualify. HP, Hit Dice, temporary HP, Death Saves, Exhaustion, spell preparation, Long-Rest effect expiry, consumables, dawn/day recovery, Pact Magic, and resources that already recover on a Short Rest are excluded.

The separate **Short Rest Homebrew Cooldown** setting uses Foundry server time and defaults to 5 minutes. It restricts only the additional homebrew recovery; the native Short Rest always continues normally. A value of 0 permits the homebrew layer on every completed Short Rest while transaction locks and rest-session idempotency still prevent duplicate clicks. Every applied recovery, cooldown result, or no-resource result is written to chat for auditing.

<p align="center">
  <img src="../assets/tutorial/rest-management.png" alt="Character Keeper optional Long Rest action" width="780">
</p>

## Rules Assistance

Character Builder includes an optional GM-controlled runtime layer named **Rules Automation Assistance**. It is disabled by default and is intended to help newer players avoid missing deterministic passive bonuses and effects that the D&D5e system does not fully apply on its own.

The Settings screen provides a master switch plus **Configure Assistance Rules**, where the GM can enable or disable each supported rule independently. Turning the master switch off pauses every assistance without erasing the individual choices, so a world can disable only the rules already covered by another automation module.

The current rule list includes:

- Great Weapon Fighting;
- Thrown Weapon Fighting;
- Cleric — Blessed Strikes: Potent Spellcasting;
- Druid — Elemental Fury: Potent Spellcasting;
- Wizard — Empowered Evocation;
- Bard — Bardic Inspiration hidden-outcome-safe post-roll choice and consumption;
- Mage Armor Effect Application, including Armor of Shadows;
- Warlock Cantrip Native Binding;
- Paladin — Lay on Hands: Remove Poison;
- Contextual Roll Modifiers;
- Source-to-Target Damage Riders (Hunter's Mark / Hex);
- Bard — Cutting Words manual reaction assistance;
- Concentration & Dependent Effects;
- Temporary Transformation Actor Cleanup;
- Druid — Wild Shape Restore Lifecycle;
- Summon Profile Level Guard;
- Weapon Mastery Chat Assistance;
- Require Ammunition (Off by default);
- Glancing Blows (Off by default).

Roll-modifier assistance uses native D&D5e roll hooks and changes only the current roll configuration. Weapon Mastery damage assistance posts specialized native D&D5e `DamageRoll` messages from the source weapon without permanently editing its formula. Effect assistance reuses the native Active Effect already supplied by the source spell or feature. Rules Assistance never creates duplicate weapons, duplicate spells, duplicate Activities, replacement chat commands, or permanent formula edits.

Bardic Inspiration assistance runs only when an official native Bardic Inspiration effect is already present, but its player-facing decision is intentionally **not conditioned on hidden success or failure**. Every eligible attack roll, ability check, skill check, tool check, or saving throw receives the same compact **Use / Keep** decision while the effect remains available. The player sees the roll total and Inspiration die only; AC, DC, Success, and Failure remain private to D&D5e's normal GM adjudication. The transparent decision has no visual blur, remains draggable and on top, and functionally blocks other actions until resolved. The original Bardic Inspiration use is not spent again. Effects originating from Items remain under the Item Creator runtime.

When the die is used, the public assistance message reports only the original total, bonus, and resulting total. Character Builder sends the GM a separate private resolution containing the hidden target/success information when it is available.

Post-roll providers can coordinate through `game.modules.get("dnd5e-character-builder").api.rollResolutionQueue`. Protocol v2 preserves `Symbol.for("dnd5e.roll-resolution-queue.v1")` for compatibility while adding explicit `markPending`, `finalize`, `getResolution`, and `waitForFinalized` methods. Native resolution finishes first, Character Builder uses phase `character` (priority 200), and item runtimes use phase `items` (priority 300). The structured queue may retain `target` and `succeeded` internally for coordination and GM-side resolution, but providers must never use a hidden outcome to decide whether a player-facing prompt appears.

Mage Armor is applied automatically to one eligible target after a successful use. The target cannot be wearing equipped light, medium, or heavy body armor; clothing and shields do not block the effect. A repeated cast refreshes the existing native effect instead of stacking another copy, and equipping body armor ends Mage Armor. Armor of Shadows always resolves to the Warlock using the Invocation.

Enable **Warlock Cantrip Native Binding** to maintain Agonizing Blast, Repelling Blast and Eldritch Spear on eligible Warlock cantrips. Choose a damaging cantrip for Agonizing Blast, a cantrip with an attack for Repelling Blast, or a damaging cantrip with at least 10 feet of range for Eldritch Spear. Different invocations can share one cantrip. Repeating one invocation requires a different cantrip. Combat movement depends on your automation setup.

With Pact of the Legion, open Find Familiar and use Summon Fel Imp or, with Call of the Void, Summon Voidwalker. These Warcraft summons use a Magic action without a spell slot and use the Fiend creature type. The ordinary summon keeps its own choices.

**Weapon Mastery Chat Assistance** enriches the native D&D5e attack Activity card rather than creating a replacement card. Eligibility comes from the originating Actor's native `WeaponData.masteryOptions`; when D&D5e offers multiple mastery options, the assistance follows the mastery recorded on the actual attack roll instead of assuming the weapon's printed default. Every supported mastery is represented by a compact native content link to the D&D5e mastery reference. Graze adds a contextual damage button only after a provable miss, Cleave adds a specialized weapon-damage button alongside the native Attack/Damage controls, and Topple may display only its final calculated DC. Vex, Sap, Nick, Push, and Slow remain link-only. The service creates no persistent target, turn, distance, or Action Economy state.

**Require Ammunition** is **Off by default**. When enabled, Character Builder checks the exact native D&D5e ammunition options for a Weapon Attack that has the Ammunition property. If none of those options has a usable quantity, the attack is cancelled before the roll with `No eligible ammunition is available in this character's inventory.` If eligible ammunition exists, Character Builder immediately gets out of the way and the normal D&D5e attack dialog handles the already-selected ammunition and the list of available alternatives.

Character Builder does **not** select ammunition, persist ammunition preferences, consume quantity, calculate magical ammunition bonuses, modify damage, add a remaining-ammunition footer, or implement special-ammunition effects. Those responsibilities belong entirely to D&D5e 6.x. The former custom Ammunition Automation has been removed rather than migrated.

Lay on Hands `Remove Poison` waits for the native Activity to complete and spend its normal 5-point cost, then removes only the native `Poisoned` status from the single recorded target. It never searches for or deletes unrelated Active Effects.

**Contextual Roll Modifiers** are source-agnostic and ephemeral. Active Effects may declare a formula, advantage, or disadvantage that applies to rolls made by their owner or to incoming rolls against their owner. The runtime evaluates the declaration against the current roll and target and never writes the modifier permanently onto the attacker, weapon, or Actor. Blade Ward 2024 is the first incoming-roll adapter: while its concentration-bound effect is active on the caster, an attack made against that caster receives `-1d4` on that attack roll. Save-gated debuffs can use the same runtime after their effect is applied to a target. No target selected means no incoming modifier is guessed.

**Source-to-Target Damage Riders** extend contextual automation to damage that exists because a specific source Actor has marked or cursed a specific target. The runtime resolves the controller from the target effect, requires that controller to be the current attacker and that target to be the single selected target, then appends the source document's own Damage Activity to the native Attack damage process. Hunter's Mark uses `Bonus Mark Damage`, upgrading to Foe Slayer's native improved Activity when present; Hex uses `Bonus Hex Damage`. The formulas and damage types remain source-authored rather than hard-coded into weapons. Hunter's Mark keeps the native validated application path. Hex uses a focused compatibility path because D&D5e 5.3.3 can create the usage message without exposing a usable Effects tray in this workflow: after a Hex utility Activity that declares the six curse effects is used, Character Builder presents those same source-authored `Hexed Strength/Dexterity/Constitution/Intelligence/Wisdom/Charisma` choices, applies the selected native Active Effect to the single recorded target, and binds it to the live D&D5e concentration effect. Character Builder does not recreate the disadvantage mechanic or the `1d6` damage formula.

**Cutting Words** remains a manual Bard decision. The Bard targets a hostile roller to reduce that creature's most recent eligible Attack/Ability/Skill/Tool roll, or targets a friendly recipient to arm a reduction against the latest pending Damage message. On D&D5e 6.x, the Recent Roll Registry reads the native structured ChatMessage types (`attack`, `check`, and `damage`) and Check system data rather than legacy roll flags or rendered chat HTML. Attack and Check eligibility does not depend on hit/miss or success/failure; those outcomes remain for the GM to adjudicate. For hostile/D20 targets, the registry prefers the shared queue's finalized `currentTotal`, so later Item-origin modifiers already resolved by the queue are included exactly once before Cutting Words subtracts its die. The public handoff never includes hidden AC/DC or success/failure state. The damage mode uses the campaign-approved simplified order: D&D5e first calculates its normal final damage, then Cutting Words subtracts the Bardic die immediately before HP/temporary HP are changed. No automatic success-sensitive prompt appears. Cutting Words consumes the same native Bardic Inspiration reserve used by the normal Inspiration Activity.

Character Builder also exposes a versioned **Resource Consumption Event** after D&D5e finishes native Activity consumption. Consumers can subscribe through `api.resourceEvents` to learn which reserve actually changed and which Item/Activity caused it. This deliberately does not mean that a Bardic Inspiration effect was granted to a target.

**Concentration & Dependent Effects** keeps D&D5e authoritative for concentration documents and target-effect cleanup. A Concentration roll is kept pending until the shared post-roll queue reaches its final total, including Character Builder and Item-origin providers. If the final result still fails, Character Builder leaves concentration active and posts a GM decision card in Chat. **Keep Concentration** preserves the current state; **Drop Concentration** calls the native `Actor.endConcentration()` API, after which D&D5e removes dependent effects normally. For World-Time expiry, Foundry remains the sole finite-duration authority; if it marks the concentrating effect expired but leaves that live concentration marker behind, Character Builder re-checks the completed native state and invokes `Actor.endConcentration()` once. Character Builder also corrects the native concentration-request edge case where clicking a whispered DC request while another non-concentrating Actor is targeted would otherwise roll that wrong Actor. Non-concentration effects remain unaffected.

**Effect Duration Lifecycle** follows one authority per timing model. Foundry VTT 14's native ActiveEffect registry owns finite durations expressed in real game time (seconds, minutes, hours, days) and evaluates them against World Time, including large time jumps. Character Builder does not delete those effects a second time. Short/Long Rest cleanup is reserved for effects whose own lifecycle explicitly names that rest; a finite effect does not end early merely because a rest occurred. Round/turn timing remains combat-owned, and indefinite/passive effects are preserved.

**Managed Summons** runs after native D&D5e Summon Activities and materializes finalized summons as linked managed Actors without changing native summon count, placement, profiles, attacks, AC, PB, damage, or concentration rules. Managed Actors inherit ownership from the summoning Actor, may be organized in per-character `<FirstName> - Companions` folders, and are tracked by summoner, source Item, Summon Activity, and summon instance. Fresh materialization is reconciled generically to the final D&D5e-derived maximum HP after profile and scaling changes have resolved. Concentration-bound managed summons are cleaned only after concentration is confirmed ended, including native World-Time expiry. Source-specific exclusive policies remain automatic. Generic non-concentration recasts from the same Item + Activity do not guess whether multiples are legal; the active GM receives a private Replace Previous / Keep Both decision. Reaching 0 HP also creates a private GM decision to Remove or Keep the summon, while Primal Companion additionally supports spell-slot revival of the same managed Actor.


**Temporary Transformation Actor Cleanup** (except Wild Shape with DAS Full) completes the native D&D5e revert lifecycle when a player, rather than a GM, cancels a transformation. After D&D5e has restored the original character/token state, the active GM removes only temporary Actor documents whose native transformation flags prove they belong to that original Actor's transformation chain. The cleanup is generic to native transformations and never identifies Actors by creature name, type, folder, or ownership. Original character Actors and source-form Actors are never deleted by this rule.

**Druid — Wild Shape Restore Lifecycle** (delegated with DAS Full) keeps D&D5e authoritative for the transformation itself. When the native Wild Shape preset is restored, Character Builder clears the form's remaining Temporary HP before D&D5e copies preserved state back to the original Actor. After native damage reduces the transformed Druid's real HP to 0, Character Builder invokes D&D5e's own `Restore Transformation` lifecycle. Losing only the Wild Shape Temporary HP does not end the transformation, and other transformation presets such as Polymorph are untouched.

**Save-Gated Effect Application** reuses D&D5e's native Effects tray instead of auto-applying a debuff from a hidden save result. For supported compatibility adapters, Character Builder ensures the source Activity exposes a non-transfer effect profile in the usage card. The tray is visible to the GM, who applies the effect only to targets that actually failed. D&D5e then creates the target Active Effect and, for a concentrated source, automatically binds it to the concentration through `flags.dnd5e.dependentOn`. Bane 2024 is the first regression adapter. If the official Item already contains a mechanical Bane effect, Character Builder links that native effect rather than adding a duplicate modifier; only a missing/empty effect profile receives the generic contextual fallback.

For cross-module effects, Character Builder exposes `api.contextualRollModifiers` and `api.contextualEffects`. External runtimes can register a contextual-effect provider or create/bind an effect to a lifecycle without depending on spell names. The shared protocol symbol is `Symbol.for("dnd5e.contextual-roll-modifiers.v1")`.

Rules Automation Assistance works most reliably with characters created, leveled, and maintained through Character Builder and Character Keeper. Manually created characters remain supported whenever the required native data can be identified, but managed bindings and automatic reconciliation may be limited.

## Wizard Spellbook Management

Eligible Wizards receive a spellbook-management launcher.

The scribing flow can:

- detect eligible written spells and Spell Scrolls;
- show cost, time, and configured Arcana-check requirements;
- explain failure consequences before confirmation;
- protect the final operation with a true modal transaction;
- prevent duplicate confirmation windows and multiple submissions.

<p align="center">
  <img src="../assets/tutorial/wizard-spellbook.png" alt="Wizard spellbook-management launcher" width="780">
</p>

## Epic Boon Gifts

When enabled, Game Masters can grant pending Epic Boons to Player Characters through the same progression tools used for Level Ups.

**Only for Eligible Characters** is on by default and keeps the grant for level 20. Turn it off to reward an epic deed at any level: the Tool shows the level of each character and warns before the grant. Only the level is waived. The other prerequisites of the boon and the protection against taking it twice still apply, and the Epic Boon of level 19 still comes with the Level Up. A character with an open Level Up finishes it first.

Pending gifts can be revoked before redemption. Applied boons remain on the Actor even if future grants are disabled.

## Content Sources

Character Builder reads enabled compendia instead of rebuilding or cloning their catalogs.

1. Open **Character Builder Settings → Configure Content Sources** to open the native D&D5e source configuration. Enable the Item and Actor compendiums your campaign uses. These choices also affect the native system's browser outside Character Builder.
2. Open **Source Priority** and drag enabled content sources (books/packages) into the desired order (highest priority first). Use Shift + Up/Down for keyboard reordering. Save the order; this window does not enable or disable content.
3. When two eligible Item documents share the same type and nonempty identifier, the highest-priority source is preferred. Equal display names alone do not establish identity. A closed Advancement pool still defines the allowed documents. Verified official Legacy/Modern subclass aliases are compared for browsing only; the selected source document and its identifier remain unchanged.

The optional **Starting Equipment Shop** uses a fixed book preference for its curated inventory. Native activation and player access still apply. See **Buying additional starting equipment** above.

All enabled compendiums in a source share one position. A disabled pack stays disabled even if other packs in that source are enabled. Use **Feat filters** to narrow a single choice to an individual compendium. Temporarily disabled sources retain their saved positions and new enabled sources append. The catalog refreshes when the next Builder, Level Up or Keeper context is loaded; reopen an already open selection when changing sources mid-workflow. A world reload is not needed under the normal native source setting contract.

A mandatory ItemGrant can resolve an exact authored dependency even when that dependency's compendium is disabled for browsing. A disabled elective choice is rejected rather than silently exchanged for a different UUID. This preserves native Advancement receipts. Existing committed characters are not rewritten.

Examples include the Player's Handbook, Dungeon Master's Guide, SRD packages, third-party class/subclass modules, and world compendiums. Imported or manually authored documents must use compatible native D&D5e data and valid document references. The source book label is not proof that a document comes from an official module.

For Wild Shape, enable a source containing eligible Beast NPC Actor documents, not just the class and its features. An Actor-only package can be enabled independently. The selector resolves equivalent eligible forms by source priority, displays the book/package name, then orders by numerical CR and name. Fractional CR is displayed as 1/8, 1/4 and 1/2. It does not require SRD if eligible creatures are available in another enabled compendium. Native Circle Forms uses its own higher-CR activity and shares Wild Shape uses. If ordinary Wild Shape only offers the base CR limit, use the Circle Forms activity directly. The automatic redirect without DAS may depend on the activation path. With DAS active, use Circle Forms directly; Character Builder does not redirect DAS execution. If there are too few forms, check the creature type, CR, movement, size and source settings.

Character Builder checks cantrip identifiers against verified acquisitions, including matching native choice receipts, and prevents duplicate elective selections in the same class progression. Independent class progressions remain distinct. Unconditional grants remain protected; an earlier elective choice is replaceable only through an available rule-authorized replacement. Where source declarations conflict or required references are missing, reopen the choice or correct the source rather than inventing a rule.

For subclass spellcasting introduced on a noncasting class, CB can reconcile a one-time native level-0 cantrip ItemChoice on a granted Spellcasting feature with its matching subclass cantrip ScaleValue. The link, acquisition level, quantity, spell list and ability must be consistent. Restricted or ambiguous choices are not automatically suppressed. Preserve all genuine independent grants. If the source is incomplete or conflicting, review the original native advancements before changing them. CB does not edit source compendium documents or automatically remove excess cantrips from an existing character.

A complete description of every setting, its default, scope, dependencies, and Actor impact is included in [the complete manual](#settings-reference).

The GM can also configure:

- Modern D&D or D&D 5th Edition (2014) progression rules;
- Ability Score methods;
- Level Up mode;
- multiclass rules;
- Feat, ASI +2, and Epic Boon permissions;
- Starting Equipment Shop bonus gold;
- Hit Point advancement methods;
- Wizard scribing rules;
- optional GM-managed Short/Long Rest availability;
- optional half Long-Rest recovery on Short Rest and its server-time cooldown;
- optional deterministic dice assistance;
- tutorial display controls.

### Fixes & Migrations (active GM)

Use this tool to review local effect origins, Warlock invocation levels, cantrip bindings and Warcraft summons, including the Death Knight’s Undead Steed. A missing invocation is marked for review. Inspect its acquisition history before deciding how to restore it. The scan never recreates an uncertain choice.

1. Back up your world and close active character workflows. Open **Game Settings → Configure Settings → Character Builder → Fixes & Migrations** as the active GM.
2. Click **Scan Characters**. This reads sheets without changing them. Drafts, backups and protected transactions are excluded. Entries with uncertain origins are shown for review only.
3. Check the fixes you want. Use **Select All** or **Clear Selection** as needed. Click **Run Selected Fixes**, review the count and confirm. The module rechecks the data and reports the outcome for each character.
4. Inspect the result on the character sheet. For a Warlock, check the chosen cantrip and the companion effect on Find Familiar. For a Death Knight, open Find Steed and inspect the casting options.
5. To revert, select the character under **Last fix per character** and click **Undo Last Fix**. Each run replaces the previous recovery point for that character. Undo restores only the affected items and is blocked if they have changed since the fix. Keep the world backup for older changes.

Repairs run only when the GM confirms them. This tool leaves source compendiums untouched. Use **Review Character Metadata** for leftover draft or safety markers.

### Character Data Normalizer (GM)

Use **Game Settings → Character Builder → Review Character Metadata** when a restored character is incorrectly treated as a safety backup, a draft reference is missing, or a pending Keeper session refers to an expired authorization.

1. Back up the world and close active Character Builder, Level Up, and Keeper windows. Make sure no player is committing a transaction.
2. Open **Review Character Metadata** as the active GM. Read the report; check only the repairable rows you want to clear. Review-only rows are disabled.
3. Select **Review Selected Repairs**, then confirm. Each flag is rechecked against the live world before removal. Changed or protected records are skipped; the result and detailed console log identify the outcome.
4. Reopen the affected character sheet and test the relevant workflow. A restored character with an erroneous self-linked safety marker can become eligible for ordinary Rest access after that marker is cleared.

The tool only clears specific, verified Character Builder flags: an unprotected self-linked safety marker, a missing/self-referencing draft link, or an empty unexecuted session tied to an expired authorization. It never deletes Actors, Items, feats, spells, progression, inventory, or another module's flags. Missing-source backups, archived recovery records, transaction locks and sessions containing applied or pending execution remain protected or review-only. Use the existing recovery tools for unresolved transactions; the Normalizer is not the Character Validator or Migrator.

### Restore Current Version Defaults

Character Builder Settings includes the GM-only **Restore Current Version Defaults** maintenance action. It replaces the module's world configuration with the defaults declared by the installed version and refreshes source priority without changing the native D&D5e source configuration.

The reset never deletes or modifies Actors, Items, levels, progress records, transactions, Drafts, progression ledgers, Scenes, or campaign data. A protected modal requires the GM to type `RESET`. The optional **Also reset individual user preferences** choice clears per-user tutorial suppression and tutorial revision state; the separate tutorial broadcast action remains independent.

<p align="center">
  <img src="../assets/tutorial/content-sources.png" alt="Character Builder content source settings" width="780">
</p>

## Protected Transactions

Character Creation, Level Up, Multiclass, Epic Boon redemption, Keeper changes, and Scribe Spell commits use protected transaction flows.

While a commit or confirmation is active:

- background module windows cannot take focus;
- duplicate submits are blocked;
- confirmations remain in the foreground;
- draft changes are isolated from the live Actor;
- the interface is released only after success, cancellation, or a handled failure.

<p align="center">
  <img src="../assets/tutorial/protected-transaction.png" alt="Protected Level Up transaction overlay" width="780">
</p>


## Compatibility Hardening

Character Builder is designed for worlds that may run many other modules in the same browser context.

The current compatibility policy includes:

- libWrapper-managed interception instead of direct prototype replacement;
- concrete type checks before collection access;
- no reliance on non-standard `Array.prototype.first()` or similar convenience extensions;
- module-prefixed Handlebars helpers and Application classes;
- a namespaced public API at `game.modules.get("dnd5e-character-builder").api`;
- the legacy `game.characterBuilder` alias retained for existing beta macros;
- native Application close hooks retained as a fallback for protected Advancement cleanup.

These protections reduce conflicts, but Foundry modules still share one JavaScript environment. Reproducible compatibility reports should include the complete active-module list.

See the [complete manual](#compatibility-and-conflict-reports) for compatibility notes and the conflict-report checklist.

## Scope and Responsibility

Character Builder is responsible for delivering the Items, spells, features, effects, ownership, Advancements, flags, and resources required by the selected rules and choices.

After those resources are correctly present on the Actor, normal mechanical execution—activities, damage, targets, effects, consumption, recovery, and standard spell preparation—is handled by Foundry VTT and the D&D5e system.

## Support and Bug Reports

Foundry **Game Settings** includes a separate **Support the Creator** row with a **Buy Me a Coffee** button. Support/cross-promotion is intentionally kept outside the functional Character Builder Settings window.

Report reproducible problems through the GitHub issue tracker:

`https://github.com/hammer-PvP/DnD-5e-Character-Builder/issues`

Useful reports include:

- Foundry and D&D5e versions;
- Character Builder version;
- class/subclass and current level;
- exact steps;
- screenshots;
- exported Actor JSON when the problem concerns Actor data;
- complete active-module list when the stack includes another package or a generated `Bundle.js` file.

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for release notes.

## License and Credits

Copyright © Raphael Andrade.

See [LICENSE](LICENSE) for the complete license terms.


---

# Settings Reference


This reference describes Character Builder settings. Unless stated otherwise, settings are **world settings**, can be changed only by a Game Master, and do not require a server restart. Saving the settings window affects future Character Creation, Level Up, Character Keeper, or runtime-assistance operations; it does not retroactively delete character content.

## Splash Tutorial

### Don't Show Splash Tutorial

- **Scope:** Client/user preference.
- **Default:** Off.
- **Enabled:** The tutorial does not open automatically for that user. It can still be opened manually.
- **Disabled:** The tutorial may open according to the current tutorial revision.

### Show Splash Tutorial to Everyone Once

- **Scope:** One-time GM action, not a persistent toggle.
- **Effect:** Clears suppression for online users immediately and schedules the current tutorial revision for offline users at their next login.
- **Actor impact:** None.

## Content Sources

### Configure Content Sources (native D&D5e)

- **Scope:** World; controlled and saved by native D&D5e.
- **Default:** The existing native source configuration and rules-version defaults determine enabled Item and Actor compendiums.
- **Effect:** Controls availability in the native browser and Character Builder. Disabling a source does not delete existing character content or exact mandatory grant dependencies.
- **Reload:** Not normally required; reopen an existing selection after changing sources.

### Source Priority (Character Builder)

- **Scope:** World, GM-only.
- **Effect:** Drag enabled content sources (books/packages) into preference order. Equivalent eligible Items use type and identifier. Priority never enables a disabled compendium or changes a native closed pool. The optional starting shop always checks eligible PHB equipment before SRD 5.2 equipment.
- **Migration:** Previously stored package order is expanded; disabled packs retain their place; new enabled packs append. Native source settings are not overwritten.
- **Actor impact:** None until a new acquisition is committed.

## Rules Progression Model

### Rules Generation

- **Scope:** World.
- **Default:** Modern D&D (2024 / SRD 5.2).
- **Modern D&D:** Holds subclass selection until Class level 3 and normalizes older Class documents whose subclass choice was authored at level 1 or 2. Native D&D5e Advancement remains responsible for the actual selection and grants.
- **D&D 5th Edition (2014):** Preserves the levels authored in the selected Class and Subclass documents.
- **Actor impact:** A policy normalization pass updates only the structural subclass-choice level. Live Advancement values, Weapon Mastery, proficiencies, ItemGrant records, and ASI/Feat choices are preserved.
- **Conflict risk:** Modules that independently rewrite Class Advancement schedules may conflict.

## Ability Score Methods

At least one method must remain enabled.

### Point Buy

- **Default:** On.
- **Enabled:** Players can use the standard point-buy workflow.
- **Disabled:** Point Buy is removed from new Character Creation choices.

### Standard Array

- **Default:** On.
- **Enabled:** Players can assign the standard six values.
- **Disabled:** Standard Array is removed from new Character Creation choices.

### Custom Array

- **Default:** Off.
- **Enabled:** Players can assign the six GM-configured positional slots.
- **Disabled:** The saved six values remain stored but are not offered.
- **Values:** Each slot must be a whole number from 1 to 20. Equal numbers remain distinct slots.
- **Suggested Array:** With Custom Array enabled, Apply Suggested Array fills the six slots with the Dungeon Dudes example (17, 15, 13, 12, 10, 8). Edit freely and save the settings to apply. Players still see Custom Array.

### Roll

- **Default:** On.
- **Enabled:** Players can generate rolled sets.
- **Disabled:** Rolled Ability Scores are not offered.

### Manual Entry

- **Default:** Off.
- **Enabled:** Players can enter Ability Scores manually.
- **Disabled:** Manual entry is not offered.
- **Limits:** Whole numbers from 1 to 30. The Background increase stops at 20.
- **Risk:** Enabling manual entry intentionally gives the player freedom outside the automated point/array limits.

### Roll Mode

- **Default:** Limited Rolls, 2 complete sets.
- **Single Roll:** Exactly one complete set.
- **Limited Rolls:** Allows the configured number of complete sets, including the first.
- **Unlimited Rolls:** Does not impose a set limit.
- **Actor impact:** Only new or currently edited creation Drafts are affected.

## Starting Equipment Shop

### Shop Bonus Gold

- **Scope:** World.
- **Default:** 0 GP.
- **Effect:** Adds the configured GP to a Character Creation Draft as soon as creation begins. The currency remains available whether or not the Shop is opened.
- **Disabled equivalent:** Set to 0.
- **Existing Actors:** Not changed.

### Custom Background Gold Amount

- **Scope:** World, GM-only.
- **Default:** 50 GP. Set to 0 to disable this grant.
- **Effect:** Sets the currency-only starting equipment contribution for a newly selected Custom Background. Class equipment and Shop Bonus Gold are independent; unspent currency remains available through the existing Shop budget.
- **Existing Actors and confirmed Background snapshots:** Not rewritten. Other Custom Background benefits are unchanged.

## Level Up Availability

### Advancement Method

- **Default:** Milestone — GM Grant Required.
- **Experience Points:** Level Up becomes available at the next total-character-level XP threshold.
- **Milestone:** A GM must grant Level Up for that Actor.
- **Actor impact:** Changes availability only; it does not alter existing levels or XP.

### Level Up Ready Sound

- **Scope:** World, GM-only.
- **Default:** Empty (no sound).
- **File selection:** Uses Foundry's native audio File Picker; the Test button plays locally without saving.
- **Channel:** Foundry **Interface Sounds**, so each user's Interface volume controls playback.
- **XP mode:** Plays only when an Actor crosses from below to at-or-above the next character-level XP threshold. Remaining above the threshold or unrelated Actor updates do not replay the cue.
- **Milestone mode:** Plays only when a previously unavailable GM Level Up grant becomes available.
- **Recipients:** The cue is broadcast to active non-GM users explicitly owning or assigned to that Actor; the initiating client also receives Foundry's local one-off playback.

### Enable Multiclass

- **Default:** On.
- **Enabled:** Players may add a new Class during Level Up.
- **Disabled:** Only existing Classes may be advanced. Existing multiclass Actors are not modified.

### Enforce Multiclass Requirements

- **Default:** On.
- **Dependency:** Has effect only when Enable Multiclass is on.
- **Enabled:** Requires 13 in the primary ability of the current class and of the new one. Character Builder reads the ability from the class itself, and uses the Player's Handbook table for a class without that data.
- **Disabled:** Allows authorized multiclass selection without prerequisite enforcement.

### Enable Feats

- **Default:** On.
- **Enabled:** Allows optional Feat choices, including Feats that grant a +1 Ability Score increase.
- **Disabled:** Optional Feat selections are rejected after the native browser closes. Mandatory source grants and existing Feats remain unchanged.

### Enable Ability Score Improvement

- **Default:** On.
- **Enabled:** Allows the generic two-point Ability Score Improvement choice.
- **Disabled:** The generic ASI +2 route is rejected. Feat-granted +1 increases remain governed by Enable Feats.

### Enable Epic Boons

- **Default:** On.
- **Enabled:** Allows optional Epic Boon choices when otherwise eligible.
- **Disabled:** New optional Epic Boon choices are blocked. Existing Epic Boons are never removed.

### Enable Grant Epic Boons

- **Default:** Off.
- **Dependency:** Requires Enable Epic Boons.
- **Enabled:** Gives the GM controls to grant pending Epic Boon choices to Player Characters.
- **Disabled:** New grants are unavailable; already applied boons remain.

### Only for Eligible Characters

- **Default:** On.
- **Dependency:** Requires Enable Epic Boons and Enable Grant Epic Boons.
- **Enabled:** The GM can grant an Epic Boon only to level-20 Player Characters.
- **Disabled:** The GM can grant one at any level, after a warning. Only the level is waived; the other prerequisites and the protection against repeats still apply. A gift that was already granted stays valid if the setting is turned on again.

## Character Keeper — Wizard Scribing

### Allow Spell Scroll Scribing

- **Default:** On.
- **Enabled:** Eligible Wizards can copy written spells and Spell Scrolls through Character Keeper.
- **Disabled:** The Keeper scribing launcher is unavailable. Existing spellbook entries are not changed.

### Charge Wizard Scribing Costs

- **Default:** On.
- **Enabled:** Deducts the configured official 50 GP per spell level.
- **Disabled:** The checkout still reports the rules cost but charges 0 GP.

### Require Arcana Check for Spell Scroll Scribing

- **Default:** On.
- **Enabled:** Requires a public Intelligence (Arcana) check against DC 10 + spell level.
- **Disabled:** A confirmed eligible attempt succeeds automatically.

### Charge Scribing Cost on Failed Check

- **Default:** On.
- **Dependency:** Relevant only when the Arcana check is required.
- **Enabled:** A failed check consumes the Spell Scroll and charges the GP cost.
- **Disabled:** A failed check consumes the Spell Scroll but preserves currency.

## Character Keeper — Long Rest Spell Preparation

### Manage Long Rest Spell Preparation with Character Keeper

- **Scope:** World, GM-only.
- **Default:** **On**.
- **Enabled:** Cleric, Druid, Wizard, and the prepared list of a class with its own casting resource, such as the Xamã: ordinary level 1+ preparation is handled through Character Keeper at Long Rest; Paladin and Ranger receive their one-for-one replacement action. Direct player preparation remains governed by the preparation-authority/Sheet Integrity policy.
- **Disabled:** Character Keeper no longer offers these Long Rest preparation actions. Direct sheet editing is still controlled independently by the Player Sheet Integrity preparation rule.
- **GM:** GM sheet edits remain allowed in either state.
- **Authorized transactions:** Character Creation, Level Up, Character Keeper commits, grants, and other Character Builder-authorized updates bypass the player guard.
- **Commit timing:** Keeper selections remain staged until the authoritative Long Rest finishes; cancelling D&D5e or Rest Recovery leaves the live prepared list unchanged.
- **Class cadence:** Paladin and Ranger have a special full-list cadence: initial prepared spells are selected at creation, new capacity is filled on eligible Level Ups, and Long Rest permits at most one optional one-for-one replacement. Bard, Sorcerer, and Warlock remain progression-timed rather than full Long Rest re-preparation classes.
- **Prepared Spells by Class:** One list per caster class of the enabled sources. **From the book** is the default. Change it only when a book is read wrongly or the table plays in another way. The change applies from the next character or level.
- **Review tools:** The spell search/filter toolbar stays visible while scrolling long spell lists. **All** shows the ordinary preparation pool; **Prepared Only** shows the currently prepared state, **Selected Only** shows the pending selection, and **Clear Selection** explicitly clears the staged ordinary choices.

## Character Builder Tool — Party / Group filtering

- **Source of truth:** Native D&D5e **Group** Actors and their native membership. Character Builder does not store a parallel Party roster.
- **When Groups exist:** Character Builder Tool offers **All Characters** plus each native Group in its Party / Group selector.
- **When no Groups exist:** The Tool lists all non-draft character Actors, without requiring a Group.
- **Filtered operations:** Level Up grants, XP distribution and Epic Boon grants act only on character-type members visible through the selected Group; global rest grants ignore this filter. NPC and vehicle members are ignored.
- **Membership editing:** **Open Group** opens the native D&D5e Group sheet; add/remove members there.
- **Primary Party:** Not required and not modified by Character Builder. Multiple Groups can be used independently.

## Character Keeper — GM-Managed Rest Availability

See the Character Keeper 2.0 GM guide above.

## Character Keeper — Player Character Sheet Integrity

### Player Character Sheet Integrity

- **Scope:** World, GM-only.
- **Default:** **Off**.
- **Master switch:** Enables or disables the entire integrity layer without erasing the individual package choices.
- **Configure Integrity Rules:** Opens a separate GM configuration window with seven broad checkboxes. Every checkbox includes a short description of exactly what it protects and what normal gameplay remains available.
- **Recommended defaults:** The six structural packages are enabled by default; Hit Point Fields is disabled by default.
- **Character Data & Proficiencies:** Restricts manual Actor data such as name, portrait, biography, abilities, skills, saving throw proficiencies, languages, traits, senses, movement, and similar structural fields. Normal HP/gameplay state is not converted into a progression audit.
- **Inventory & Item Editing:** Restricts direct add/remove/duplicate/edit, external drops, and manual quantity/uses changes for weapons, equipment, consumables, containers, loot, and tools. Normal use/consumption, equip, attune, favorites, same-Actor sorting, and authorized programmatic inventory transfers remain available.
- **Character Content & Progression:** Restricts direct spell/feat/species/background/class-feature editing, Active Effect changes, external character-content drops, and unauthorized native Advancement changes. Normal casting and feature use remain available. When the GM explicitly disables this package while the master switch is enabled, Character Builder's direct class/subclass progression guard is relaxed for that intentionally permissive configuration.
- **Resources & Spell Slots:** Restricts manual spell-slot pips, Actor resources, Heroic Inspiration, and chat-card **Refund Resource**. Normal Activity consumption, rest recovery, and automated resource changes remain available.
- **Currency:** Restricts manual currency values on the Actor and containers. The native D&D5e Currency Manager remains available for Convert/Transfer, and Item Piles/API transactions remain supported.
- **Prepared Spell Limit:** When manual preparation is available, players cannot exceed the class's canonical normal preparation limit. When **Manage Long Rest Spell Preparation with Character Keeper** is enabled, the Keeper owns those Long Rest preparation changes instead. Always Prepared and feature-granted spells are excluded from the count.
- **Hit Point Fields:** Optional and disabled by default. When enabled, prevents protected players from typing directly into Current HP, Maximum HP, Temporary HP, and Temporary HP Maximum sheet controls **and** prevents manual HP changes through an HP-configured Token HUD resource bar. Native damage, healing, rests, Activities, automation, and GM edits remain available.
- **Allow Casting Unprepared Spells:** Configured only inside **Configure Integrity Rules**. **On** allows ordinary unprepared level 1+ spells; **Out of Combat Only** permits them only outside a started Combat; **Off** requires preparation everywhere. This casting policy is independent from the Character Keeper preparation-edit lock. Wizard Ritual Adept retains the qualifying out-of-combat ritual exception when casting is Off.
- **Prepared-limit activation:** When this package becomes active, any existing excess normal prepared spells on player-owned protected Actors are automatically unprepared from highest spell level to lowest. Within the same level, bottom-most entries are removed first. The GM is never asked to choose those excess spells one-by-one.
- **Prepared-limit warning:** A player attempting to prepare beyond the limit receives a normal Foundry warning such as `Paladin prepared spell limit reached (6/6). Unprepare another spell before preparing this one.` Despreparing is always allowed.
- **Prepared-count scope:** Daily preparation is handled by the preparation and Keeper controls; the module does not provide a standalone repair wizard.
- **Inventory integrations:** The restriction is intentionally applied to native/manual sheet UI paths, not globally to `Actor.createEmbeddedDocuments`, Item update/delete APIs, or D&D5e Activity consumption. Item Piles and other programmatic/API-based loot, trade, vendor, and transfer workflows remain compatible by design.
- **GM:** GM interaction remains unrestricted.
- **Character Builder:** Character Builder, Level Up, Character Keeper, and authorized module transactions remain unrestricted.


## Character Keeper — Optional Homebrew Rest Recovery

### Half Long-Rest Recovery on Short Rest

- **Scope:** World, GM-only.
- **Default:** **Off**.
- **Enabled:** After D&D5e completes a native Short Rest, Character Keeper additionally restores half of every eligible Long-Rest-only reserve, rounded down.
- **Disabled:** Character Builder performs no additional recovery. The Short Rest remains completely native.
- **Formula:** `min(missing, floor(maximum / 2))`.
- **Examples:**
  - Maximum 4, all 4 spent: recover 2.
  - Maximum 4, only 1 spent: recover 1.
  - Maximum 3, all 3 spent: recover 1.
  - Maximum 1: recover 0.
- **Eligible:**
  - normal spell slots recovered on Long Rest but not Short Rest;
  - Actor resources marked Long Rest and not Short Rest;
  - Item uses with Long-Rest-only recovery;
  - Activity uses with Long-Rest-only recovery.
- **Excluded:**
  - HP, Hit Dice, temporary HP, Death Saves, Exhaustion;
  - spell preparation and effects that expire on Long Rest;
  - consumable quantities and dawn/day recovery;
  - Pact Magic and any reserve already recovered by a native Short Rest;
  - resources with maximum 1, because half rounds down to 0.
- **Order:** The native Short Rest runs exactly once. The homebrew layer is applied afterward through a protected GM-authoritative transaction.
- **Audit:** Every applied recovery is listed in chat. A cooldown or no-resource result is also reported.
- **Conflict risk:** Disable this option when another rest module implements the same additional recovery.

### Short Rest Homebrew Cooldown

- **Scope:** World, GM-only.
- **Default:** 5 minutes.
- **Dependency:** Has effect only while Half Long-Rest Recovery on Short Rest is enabled.
- **Effect:** Uses Foundry's synchronized server time to limit only the additional homebrew recovery for each Actor.
- **During cooldown:** The native Short Rest still completes normally, including Hit Dice, Pact Magic, and ordinary Short-Rest resources. Only the extra homebrew recovery is skipped.
- **0 minutes:** Allows homebrew recovery on every completed Short Rest. Transaction locks and rest-session idempotency still block duplicate clicks and simultaneous requests.
- **Range:** 0–10080 whole minutes.
- **Persistence:** The Actor stores the next eligible server timestamp, so reloading the world does not reset the cooldown.

## Rules Automation Assistance

### Rules Automation Assistance

- **Scope:** World, GM-only.
- **Default:** Off.
- **Enabled:** Runs only the individually enabled assistance rules.
- **Disabled:** Suspends all assistance without erasing the per-rule choices.
- **Actor impact:** Does not remove Items or permanently rewrite weapon/spell formulas.
- **Conflict risk:** Disable individual rules already automated by another module.

### Configure Assistance Rules

Each rule is enabled by default inside the saved rule set, but does nothing while the master switch is off.

- **Great Weapon Fighting:** Treats eligible weapon damage die results of 1 or 2 as 3.
- **Thrown Weapon Fighting:** Adds the fighting-style bonus to eligible thrown attacks.
- **Cleric — Blessed Strikes: Potent Spellcasting:** Adds Wisdom to eligible Cleric cantrip damage.
- **Druid — Elemental Fury: Potent Spellcasting:** Adds Wisdom to eligible Druid cantrip damage.
- **Wizard — Empowered Evocation:** Adds Intelligence to one eligible damage roll of a Wizard Evocation spell.
- **Bard — Bardic Inspiration:** While the official native Bardic Inspiration effect is available, every eligible attack roll, ability check, skill check, tool check, or saving throw receives the same compact post-roll decision. Choosing Use rolls the source Bard's current die and removes the native effect; choosing Keep leaves it untouched. Item-origin effects are excluded.
  - Prompt visibility never depends on hidden AC/DC success or failure. The player sees the current total, source Bard, die, and **Use / Keep** only.
  - The decision has no visual blur/backdrop, remains draggable and on top, but is functionally modal: other clicks/actions are blocked until the decision is resolved.
  - When used, the public result reports totals only. A separate GM-only resolution may include the hidden target and Success/Failure result.
  - Uses the shared per-roll `character` phase before any `items`-phase provider. It returns its updated total without finalizing the queue early; finalization occurs only after all ordered providers/lifecycle finalizers complete. Structured `target` / `succeeded` data are internal coordination data and must not be used by providers as a player-facing prompt visibility condition.
- **Mage Armor Effect Application:** Applies and maintains the native Mage Armor effect on eligible targets.
- **Warlock Cantrip Native Binding:** Maintains the native enchantment on the cantrip selected by the Invocation.
- **Paladin — Lay on Hands: Remove Poison:** After the native activity successfully spends its Lay on Hands cost, removes the native `Poisoned` status from the single recorded target using the D&D5e status API.
- **Contextual Roll Modifiers:** Reads declarative modifiers from active effects on the roller or the single current target and applies them only to the current native roll. Blade Ward 2024 is the first official adapter (`Incoming Attack Roll -1d4`). The runtime never writes the penalty onto the attacker or weapon.
- **Source-to-Target Damage Riders:** Appends a source document's native Damage Activity to the current Attack damage process only when that source Actor controls the matching effect on the single selected target. Hunter's Mark and Hex are the initial adapters; Foe Slayer supplies Hunter's Mark's improved native damage Activity when present. Hex also records the controller/source binding when D&D5e creates the GM-selected native `Hexed <Ability>` target effect, repairing its concentration dependency if an intermediary native usage card lost that anchor.
- **Bard — Cutting Words:** No automatic popup. A hostile target binds to its latest eligible Attack/Ability/Skill/Tool roll; a friendly target binds to the latest pending Damage message. The approved damage mode subtracts the Bardic die from D&D5e's final calculated damage immediately before HP, after normal resistance/vulnerability/immunity math.
- **Concentration & Dependent Effects:** After all Character/Item post-roll providers resolve, a final failed Concentration save does **not** immediately end concentration. Character Builder posts a GM-only decision in Chat. **Keep Concentration** preserves the effect; **Drop Concentration** calls native `Actor.endConcentration()`, after which D&D5e handles dependent effects normally. A post-roll bonus that turns the save into a success never creates the decision card. Foundry VTT 14 remains authoritative for finite World-Time expiry; Character Builder only finalizes a still-live concentration marker after Foundry has already marked that concentrating effect expired.
- **Temporary Transformation Actor Cleanup:** After a player completes a native transformation revert, asks the active GM to remove only temporary Actor documents proven by D&D5e transformation flags to belong to that chain.
- **Druid — Wild Shape Restore Lifecycle:** On native Wild Shape restore, clears remaining Wild Shape Temporary HP before the original Actor receives preserved state. If native damage reduces the transformed Druid's real HP to 0, invokes D&D5e's own Restore Transformation. Temporary HP reaching 0 by itself does not end Wild Shape.
- **Managed Summons:** Materializes native D&D5e summons as linked managed Actors after `dnd5e.postSummon`, inherits ownership from the summoning Actor, preserves the native number of summons, tracks each native invocation as one summon instance, and reconciles every fresh managed summon to D&D5e's final derived maximum HP. Concentration-linked summons are cleaned only after the concentrating Active Effect is confirmed gone. Known exclusive source policies stay automatic; ambiguous generic non-concentration recasts and 0 HP outcomes are resolved by GM-only chat decisions.
- **Managed Summons — Organize Companion Actors in Folders:** Stores managed summon Actors in a per-summoner Actor folder named `<FirstName> - Companions`. Disable this option to keep managed Actors at the Actor Directory root.
- **Summon Profile Level Guard:** Immediately before D&D5e calculates/consumes Activity resources, blocks a native Summon Activity when its own source-authored `level.min` / `level.max` profile restrictions leave `availableProfiles` empty at the effective spell/feature level. No slot or Item use is consumed. The rule is generic and also applies to constrained Summons invoked by native free-cast Forward Activities.
- **Weapon Mastery Chat Assistance:** Enriches the originating weapon Attack Activity card only when D&D5e confirms a mastery option for that Actor/weapon. The mastery name is a compact native link to the official D&D5e mastery reference. Graze adds a contextual damage button after a provable miss, Cleave adds a specialized weapon-damage button that omits a positive attack-ability modifier, and Topple shows only its calculated DC. Vex, Sap, Nick, Push, and Slow are link-only. No target, distance, turn, once-per-turn, or Action Economy state is tracked.
- **Require Ammunition:** **Off by default.** For a Weapon Attack with the Ammunition property, checks D&D5e's own prepared `ammunitionOptions`. If no option has usable quantity, cancels the attack before the roll and warns `No eligible ammunition is available in this character's inventory.` If any eligible option exists, Character Builder performs no further ammunition work. The native D&D5e dialog owns selection and alternatives, and D&D5e owns quantity consumption, magical ammunition bonuses, damage linkage, auto-destroy, and any native ammunition behavior.
- **Glancing Blows:** **Off by default.** Opens **Configure** with four fixed attack-margin bands (`>= +1`, `0`, `-1`, `<= -2`). Each band has its own enable checkbox and a dropdown using the native D&D5e multiplier labels `0`, `¼`, `½`, and `1`; defaults are `1`, `½`, `¼`, and `0`. Unchecked bands use normal D&D5e hit/miss behavior. Critical/fumble results remain native. The rule supplies only a per-target multiplier to D&D5e Damage Application; D&D5e still calculates resistance, vulnerability, rounding, HP changes, and applies the damage.
- **Ranger — Primal Companion:** Keeps its source-specific one-companion replacement policy while generic materialization and fresh-HP reconciliation live in Managed Summons. At 0 HP, the active GM receives a decision card that can spend one currently available spell slot to revive the same managed companion at full HP, remove it, or keep it at 0 HP. D&D5e remains authoritative for AC, PB, Beast's Strike, damage, effects, and maximum HP.
- **Paladin — Find Steed:** Keeps its source-specific one-steed replacement policy. Generic fresh-HP reconciliation is handled by Managed Summons after D&D5e has resolved all profile/scaling data; profile eligibility, AC, attacks, maximum HP, and scaling remain native.
- **Homebrew — Healing Potion: Maximum Healing as Action:** Disabled by default. Eligible Healing Potions keep their native Bonus Action healing and gain a Character Builder-managed Action Healing Activity that maximizes every numeric die with Foundry's native `minN` modifier. **Configure Potions** auto-recognizes official Healing Potions and lets the GM register third-party/homebrew consumables by drag-and-drop. The Assistance/Potion configuration windows are intentionally non-modal so the GM can keep them open while browsing World Items and Compendiums; only the focused Activity choice after a drop is modal when needed.

## Resources & Homebrew — Blind Skill & Tool Checks

- **Scope:** World, GM-only.
- **Default:** **Off**.
- **Enabled:** Skill and Tool checks keep the complete native D&D5e roll configuration, including Normal/Advantage/Disadvantage, abilities, and bonuses, but the final Chat message is forced to Foundry VTT 14's modern **Blind** visibility.
- **Who can initiate:** The policy applies whether a Player or GM clicks the eligible Skill/Tool check.
- **Player visibility:** Players receive the blind/unknown result presentation and do not receive the numerical roll total.
- **GM visibility:** GMs receive the complete roll result.
- **Not affected:** Saving Throws, attacks, damage, Initiative, and spell rolls.
- **Global Chat visibility:** Character Builder never changes the user's global Chat visibility selection; the override is per eligible roll only.

## Hit Point Advancement

At least one method must remain enabled.

### Roll Hit Die

- **Default:** On.
- **Enabled:** Allows a locked public Hit Die roll for the pending class level.
- **Disabled:** Roll is not offered.

### Average

- **Default:** On.
- **Enabled:** Allows the class average HP value.
- **Disabled:** Average is not offered unless used by the minimum-average safety rule for an allowed roll.

### Maximum Hit Die

- **Default:** On.
- **Enabled:** Allows the maximum Hit Die value.
- **Disabled:** Maximum is not offered.

### Use the class average whenever a locked roll is lower

- **Default:** On.
- **Enabled:** Replaces a lower locked roll result with the class average.
- **Disabled:** Uses the locked roll result as rolled.

### Default Method

- **Default:** Average.
- **Effect:** Preselects one of the enabled HP methods. It does not force the player to use it when other methods are allowed.

## Creation Prompt

### Ask whether to use Character Builder when a new Player Character Actor is created

- **Scope:** World.
- **Default:** On.
- **Enabled:** Shows the Builder/native-choice prompt after a new Player Character Actor is created.
- **Disabled:** Suppresses only the automatic prompt. The Builder remains available from its normal launch controls.
- **Actor impact:** Existing Actors are not changed.

## Maintenance

### Restore Current Version Defaults

- **Scope:** Protected GM action.
- **Effect:** Replaces world configuration with the defaults declared by the installed module version and refreshes source priority without changing the native D&D5e source configuration.
- **Does not modify:** Actors, Items, levels, spells, features, progress records, transactions, Drafts, Scenes, or campaign data.
- **User preference option:** Can separately reset tutorial suppression/revision for individual users.


---

# Compatibility and Conflict Reports


Foundry VTT modules share one browser JavaScript context. Character Builder therefore cannot create a true sandbox around itself, but it can minimize assumptions about shared globals and coordinate unavoidable method interception.

## Required dependency

Character Builder requires libWrapper 1.13.5.1 or newer.

Official project:

`https://github.com/ruipin/fvtt-lib-wrapper`

The package manifest declares libWrapper under `relationships.requires` and includes its official manifest URL. Foundry can resolve the dependency during installation and prevents Character Builder from being enabled when the dependency is unavailable.

## Current wrapper inventory

Character Builder registers one `WRAPPER` target:

`dnd5e.applications.advancement.AdvancementManager.prototype._onClose`

The wrapper always continues the original call. It is used only to settle and clean up the protected native Advancement workflow. An official `closeApplicationV2` hook remains as an idempotent fallback. Sequential native remove/add transactions also reserve the Character Builder Advancement lane until both native windows finish, preventing another Builder workflow from entering between them.

## Shared-environment safeguards

- No direct replacement of Foundry, D&D5e, Array, Set, Map, Actor, Item, or Application prototype methods.
- No reliance on non-standard Array helpers such as `.first()`, `.last()`, `.compact()`, or `.unique()` for transaction-critical logic.
- Collection values are read through concrete Array, Set, and Map handling.
- Handlebars helpers use the full `dnd5eCharacterBuilder` prefix.
- Application windows include the unique `dnd5e-character-builder` class.
- Document flags, settings, sockets, and transaction metadata use the `dnd5e-character-builder` namespace.
- The public API is exposed through `game.modules.get("dnd5e-character-builder").api`.


## Rest Recovery 5e

Optional legacy compatibility only for unrestricted rests. Disable Rest Recovery when using the managed rest workflow.

## Conflict reports

A useful report includes:

- Foundry VTT version;
- D&D5e system version;
- Character Builder version;
- libWrapper version;
- complete active-module list;
- exact workflow and character choices;
- full browser-console stack;
- exported Actor JSON when Actor data is involved.

A stack frame from a generated `Bundle.js` should include the package or browser source path shown when the frame is opened in developer tools.



## Generic Subclass Spellcasting

When a noncasting parent Class gains spellcasting through its selected Subclass, Level Up reads the Subclass's native D&D5e spellcasting progression and class-level `ScaleValue` entitlements. Registered subclass spell lists take priority. If the subclass does not register a dedicated list, an unambiguous spell-list reference in its granted Spellcasting Feature can select a registered class list (e.g., a Wizard list) without identifying the subclass by name. A registered parent-class list is a secondary fallback.

If no usable list can be resolved, the Spells step displays an explicit diagnostic and cannot be confirmed. Generic parsing of arbitrary prose is deliberately not attempted: only a uniquely named class spell list verified in D&D5e's native registry qualifies. Native ScaleValues remain authoritative over contradictory descriptive prose.

Existing official third-caster subclass compatibility and fixed Feature grants remain intact; Character Builder does not modify the source module's Items or replace native D&D5e Advancement.


## Native advancement choices

When you create a character or level up through Character Builder, its own screens ask for the choices and the game's advancement applies them to the draft. The D&D5e dialog opens only for a kind of choice that Character Builder does not know, with the same visual style as the builder.

- **Human Versatile, Eldritch Invocations and subclasses.** Select a square to choose an item. Click the icon or name to inspect the item. The book appears below the name. Use search to narrow the list. Clear it to see the remaining options. Your selections stay in the current step.
- **Sources.** D&D5e Content Sources controls which packs are available. Source Priority determines which eligible copy appears when more than one source supplies the same identifier. Subclasses also match the parent class. If a source recommends an item such as Skilled, look for its existing card above the additional choices.
- **Change a choice.** Use the original checkbox or remove button on a selected item. After you reach the limit, remove a choice to see available alternatives again.
- **Ability Scores and Feats.** For a class advancement offering both choices, select Ability Score Improvement and allocate the points, or open Feats and choose a feat. Changing tabs clears the previous alternative on the draft, including points assigned in that step. A feat's own ability increase is a separate advancement.
- **Skills, tools, languages and size.** Click anywhere on a card. Languages follow the groups defined in the native list. Fixed grants remain on the character. When a choice cannot use cards, the native control remains available.
- **Compendium Browser.** The native browse action remains available on supported open selections. Use it for additional filters or if the inline list cannot load. Browsers opened independently of Character Builder keep their usual appearance.
- **Skip optional grants.** This action appears only when all grants are optional and none are selected. Required choices must be completed.

### Reading an advancement

Read the gold number first. **Choose 2 skills** means you need to select two skills. A counter of **1 / 2 selected** means one choice remains. **You gain** describes a grant. A fixed proficiency already supplied by your background does not use one of the two class choices. For Expertise, choose from your eligible proficiencies.

### Finding a feat

1. Open **Feats** when offered, or go to a feat choice such as **Versatile** or the **Origin Feat** step of a Custom Background. Expand **Feat filters**.
2. Under **Compendiums**, click **Clear** and check the pack you want to browse. Use **All** to include every available pack. If two books contain equivalent feats, the highest-priority copy among the checked packs appears.
3. Choose a category from those available for the step. For example, an Origin Feat choice stays limited to Origin feats.
4. Check **Any ASI** to find feats with an ability increase. Each ability button cycles through neutral, include (+) and exclude (−). With **+ STR** and **+ DEX**, a feat that can increase either ability matches. Adding **− CON** hides every feat that can raise Constitution, even if it also raises Strength. The filter reads fixed bonuses and unlocked point allocations on the feat.
5. Search by name and use the square to select a feat. Click its name or icon to read the details. A selected feat stays removable. Use **Reset filters** to clear the panel and clear the search field separately.

These filters affect the current choice only. They preserve GM settings, prerequisites and the source's allowed options. If a pack is missing, check the source configuration, your access to the pack and whether it supplies an eligible feat.

## Portent and Greater Portent

Open **Character Builder Settings → Configure Assistance Rules**. When DAS manages Portent, Character Keeper defers to it. Otherwise, use the rule preference to control the Long Rest prompt.
