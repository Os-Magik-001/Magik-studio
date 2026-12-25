// The holidays with a fixed date (New Year, Saint-Jean, Canada Day, Christmas): nobody is offered
// a call, a meeting or a shoot on them. The studio can still plan one by hand.

const FIXED = ["1-1", "6-24", "7-1", "12-25"];

// `month` from 1 to 12.
export const isHoliday = (month: number, day: number) => FIXED.includes(`${month}-${day}`);
