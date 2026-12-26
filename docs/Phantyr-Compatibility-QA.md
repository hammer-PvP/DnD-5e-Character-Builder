# Phantyr Compatibility — GM QA Guide (Experimental)

This page is for testing Character Builder **0.12.3-rc.10** with **Foundry VTT 14.371**, **D&D5e 6.1.2**, **Phantyr Mecânicas 1.4.0** and **Phantyr Cenário 1.4.0**. It does not change either Phantyr module. The official PHB and its spell source must also be installed/enabled.

## How to test safely

1. Back up the world and use a **new test Actor**; do not overwrite an established campaign character.
2. Enable both Phantyr modules. In the D&D5e native **Content Sources**, enable the relevant Phantyr packs and official spell packs. Character Builder follows those native source permissions.
3. Open the Character Builder, select Xamã (Shaman), and complete the native Class Advancement choices, including the class's own **Truques de Xamã** ItemChoice.
4. At **Spell Access**, confirm the class list is populated from the registered `class:xama` spell list, with **four prepared level-1 spells** and **no duplicate CB cantrip choice**. The native class ItemChoice should grant the two cantrips.
5. Complete creation. Inspect a newly created level-1 spell. `system.method` must be `phantyr-xama`, and `system.ability` must be `wis`. Exactly four ordinary spells should be prepared, and the native cantrips should remain.
6. Cast a prepared spell using the Phantyr casting dialog. Verify that the **Essência espiritual** Feature is consumed through the native Activity/item-uses mechanism, not through artificial ordinary spell slots. Confirm the correct cost and resulting remaining Essence.
7. Advance the test character to level 2: verify the additional prepared-list capacity is offered as **one choice**, without re-granting an existing spell or duplicating a cantrip.
8. Advance from level 2 to 3: verify access reaches second-circle spells and the total prepared-list limit becomes **eight**. Repeat at levels 5 and 11 for the third and sixth circles (separate cloned test Actors are recommended).
9. Take **Ancestralidade Compartilhada** at level 4. The trait and the extra skill must appear in **Spells & Features**, and Phantyr's own window must open neither on the draft nor on the real character after the commit. Repeat with **Arquiconjurador** on a separate test Actor: the class is chosen in the same place, and its prepared-spell limit increases. The same screen must ask for the extra prepared spells.
10. At every Xamã level from 2, **Spells & Features** must show the optional cantrip swap, and Class Progression must not. Leave it blank once and use it once. At levels 4 and 10 a new cantrip is required. From level 13, check the new **Legado ancestral** spell at 13, 15 and 17, and a single Legado swap from level 14.
11. Acid Arrow must be available from level 3 and Freezing Sphere from level 11, under their Player's Handbook names.
12. Advance an **Alquimista das Sombras** Rogue: at level 3 choose four mixtures in **Spells & Features**; at level 4 the swap is optional and superior mixtures are visible but locked; at level 13 choose two more, and the superior ones are available.
13. Control scenarios: create/level an official Cleric, Wizard, Paladin (including Blessed Warrior), Ranger, and a Warcraft class if installed. Verify their ordinary spell methods and Weapon Mastery cards are unchanged.

## Limitations of this RC

- **No full Foundry runtime test was available for this build.** Local Node.js isolated tests validate the registered spellcasting contract, the actual Xamã class fixture, creation choices and level-up context. They do not validate Phantyr's casting hooks, all Activities or the native AdvancementManager in a live world.
- The exact cadence for changing prepared spells is **not defined by the basic native spellcasting progression metadata**. This RC supports preparation selection during creation and Level Up plus numeric preparation limits. It does **not** newly claim to support Xamã preparation changes through Character Keeper Long Rest. Native rules/GM handling remain authoritative until a compatible cadence contract is identified.
- **Ancestralidade Compartilhada** and **Arquiconjurador** are configured by Character Builder only on its own drafts, using the trait list and data of the installed Phantyr files. A feat added by hand outside Character Builder still opens Phantyr's window. If those files change shape, Character Builder blocks the step with a message instead of guessing.
- Choices nested inside a trait, such as a feat that has choices of its own, still use the native D&D5e window.
- Phantyr's **Legado ancestral** higher-circle access, special casting restrictions, multiclass interactions and ritual casting are not certified by this build. Validate those independently; preserve native source grants and Activities.

## Reporting

Include Foundry/D&D5e/CB/Phantyr versions, the character class/subclass, creation or Level Up stage, the item UUID and exported test Actor JSON if possible. A failure reproducible using only D&D5e and Phantyr (CB disabled) belongs first to the Phantyr/native investigation; a failure introduced by CB belongs to Character Builder.
