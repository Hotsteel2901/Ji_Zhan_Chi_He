// Tidal stations trade time in exposed territory for safer water and a weaker Warden.
export function tideBonus(on){return [1,.87,.72][Math.max(0,Math.min(2,on))];}
export function airStep(old,submerged,dt){
  return Math.max(0,Math.min(1,old+(submerged?-.063:.48)*dt));
}
export function relayProgress(current,eligible,dt){
  return Math.max(0,Math.min(1,current+dt*(eligible?.78:-2.2)));
}
