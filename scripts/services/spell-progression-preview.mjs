import { SubclassSpellcastingService } from "./subclass-spellcasting-service.mjs";

// Mirror D&D5e computeProgression. A class learns from its own progression,
// even when multiple classes contribute to the same spell slot table.
export function spellPreview(actor, cls, state, config=CONFIG.DND5E.spellcasting) {
  if (!cls || !config || state.step!=="advancements") return [];
  function progression(c) {
    const value=c.system?.spellcasting?.progression;
    return value && value!=="none" ? value : SubclassSpellcastingService.find(actor,c.system?.identifier)?.progression;
  }
  const key=progression(cls);
  const old=Number(state.sourceClassLevel), next=Number(state.targetClassLevel);
  if (!key || next!==old+1) return [];
  const lines=[];
  const add=(label,a,b)=>lines.push({label,from:a||"—",to:b||"—",changed:a!==b});
  if (key==="pact") {
    const pact=l=>Object.entries(config.pact?.table ?? {}).filter(([k])=>Number(k)<=l).at(-1)?.[1] ?? {};
    if (!pact(next).level) return [];
    add("Pact slot level",pact(old).level,pact(next).level);
    add("Pact slots",pact(old).slots,pact(next).slots);
    return lines;
  }
  const table=config.spell?.table, rules=config.spell?.progression;
  if (!Array.isArray(table) || !rules?.[key]) return [];
  const others=Array.from(actor.items).filter(c=>c.type==="class" && c.system.identifier!==cls.system.identifier && rules[progression(c)])
    .map(c=>({level:Number(c.system.levels),rule:rules[progression(c)]}));
  function slots(level,shared=false) {
    const classes=shared?[...others]:[];
    if (level) classes.push({level,rule:rules[key]});
    const effective=classes.reduce((n,c)=>{
      const fraction=c.level/(c.rule.divisor || 1);
      const value=c.rule.roundUp?Math.ceil(fraction):Math.floor(fraction);
      return n+(classes.length===1 && value ? Math.ceil(fraction):value);
    },0);
    return table[Math.min(effective,table.length)-1] ?? [];
  }
  add(cls.name+" · Highest spell level",slots(old).length,slots(next).length);
  const a=slots(old,true),b=slots(next,true);
  b.forEach((count,i)=>{
    if (count!==(a[i]??0)) add((others.length?"Shared slots":"Spell slots")+" · Level "+(i+1),String(a[i]??0),count);
  });
  return lines;
}
