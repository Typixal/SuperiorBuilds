/** Classes that the site shows nowhere. Gear and spells of mods with the same name stay. */
export const HIDDEN_CLASSES = ['paladin'];

export const isHidden = (classId: string) => HIDDEN_CLASSES.includes(classId);
