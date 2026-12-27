/* Hover help: which element gets which tip. SOP: architecture/25_help_tips.md
   Rules are tried on the pointed element first, then each parent, so the most specific one wins. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.HelpMap = factory();
})(typeof self !== "undefined" ? self : this, function () {
  return [
    // top bar and side panel
    { sel: '.nav-tab[data-view="today"]', title: "Today", text: "Your day on one page: habits, tasks, journal, sleep and score." },
    { sel: '.nav-tab[data-view="week"]', title: "Week", text: "Plan the weeks of the month and tick off weekly tasks." },
    { sel: '.nav-tab[data-view="matrix"]', title: "Month", text: "A calendar of daily tasks and a grid of habits for each day of the month." },
    { sel: '.nav-tab[data-view="year"]', title: "Annual", text: "Your year at a glance: focus plan, life wheel and a square for every day." },
    { sel: '.nav-tab[data-view="goals"]', title: "Life", text: "Goals by area of life, plus a map of how they connect." },
    { sel: "#btnThemeModal", title: "Appearance", text: "Pick a colour style, a dashboard layout or your own blurred background picture." },
    { sel: "#btnSyncModal", title: "Sync and export", text: "Merge your Excel workbook or export a portable copy of your planner." },
    { sel: "#btnSignOut", title: "Sign out", text: "Leave this account on this device." },
    { sel: "#sideQuote", title: "Quote of the day", text: "A short line for the day. Use the arrows to see another or to write your own." },
    // today
    { sel: "#todayTiles .t-tile", title: "Quick tile", text: "Shows today's progress for this item. Click to jump to its card." },
    { sel: "#todayLine textarea", title: "Journal", text: "One line about today. It saves when you click away." },
    { sel: ".x-mic", title: "Speak your line", text: "Dictate instead of typing. Your browser sends the audio to its maker to turn it into text." },
    { sel: ".x-months", title: "Days written", text: "How many days you wrote a line in each month of this year." },
    { sel: "#todayLine", title: "One line for today", text: "A daily journal line. The bars count the days you wrote each month." },
    { sel: "#todayDays", title: "Important days", text: "Birthdays and festivals coming up. They are marked with a black dot on the Month calendar and Annual grid." },
    { sel: '[data-x="ev-add"]', title: "Add an important day", text: "Save a birthday or festival on one or more dates, once or every year." },
    { sel: "#todayChallenges", title: "Challenges", text: "A run of days with a progress bar, such as alcohol-free for 30 days. Tick each day you keep it." },
    { sel: '[data-x="ch-done"]', title: "Done today", text: "Mark today as kept. Click again to undo." },
    { sel: '[data-x="ch-edit"]', title: "Edit challenge", text: "Change the name, icon, length or level. Your ticked days stay." },
    { sel: "#todayPlanCard", title: "Today's plan", text: "Tasks for today, grouped by time of day. Add one with a time, like 'lunch with Sam 1pm'." },
    { sel: "#todaySleep", title: "Sleep", text: "Hours slept each night. Log last night with + and - to build the chart." },
    { sel: "#todayStreaks", title: "Streaks", text: "How many days in a row you kept each habit." },
    { sel: "#todayScore", title: "Today's score", text: "Share of today's habits, tasks and side quests you have finished." },
    { sel: "#todayHabits", title: "Habits", text: "Tick today's habits. The bar shows how much of the month you have kept." },
    { sel: "#todayClear", title: "Clear your head", text: "Type anything on your mind and it is sorted into tasks, habits or notes." },
    { sel: "#todayTop3", title: "Top 3", text: "The three things that matter most today." },
    { sel: "#todayWater", title: "Water", text: "Count glasses of water. Tap + for each one." },
    { sel: "#todayMove", title: "Movement", text: "Minutes you moved today." },
    { sel: "#todayReading", title: "Reading", text: "Pages you read today." },
    { sel: "#todayCheckin", title: "Check-in", text: "Rate your mood and energy for today." },
    { sel: "#todayList", title: "The list", text: "A loose list of things to do that have no date." },
    { sel: "#todayYear", title: "Your word for the year", text: "The word you chose to guide this year. Open Year to change it." },
    { sel: "#todayQuests", title: "Side quests", text: "Small bonus tasks that earn extra points when done." },
    // month
    { sel: ".cal-task", title: "Task", text: "Drag it onto another day to move it. Tick the circle when done." },
    { sel: ".cal-add", title: "Add a task", text: "Add a task to this day." },
    { sel: ".cal-tile", title: "A day", text: "Tasks for this day. Drop a task here to move it. A black dot marks an important day." },
    { sel: "#habitMatrix", title: "Habit matrix", text: "One row per habit, one square per day. Click a square to tick it." },
    { sel: "#btnAddHabit", title: "Add a habit", text: "Start tracking a new habit this month." },
    { sel: "#tabCalendar", title: "Calendar", text: "Daily tasks laid out on the month." },
    { sel: "#tabMatrix", title: "Habit matrix", text: "Habits against days of the month." },
    // annual and life
    { sel: ".yd-cell", title: "A day of the year", text: "Darker means more habits done. Click for that day's details, important days and the same day in other years." },
    { sel: ".year-chip", title: "Year", text: "Switch year." },
    { sel: "#yearPlan", title: "Year plan", text: "Your yearly areas as bubbles. Click one to open its branches, or switch to the tree." },
    { sel: ".life-wheel-svg", title: "Life wheel", text: "How satisfied you are in each area. Rate the areas on the left." },
    { sel: ".seg-pip", title: "Rate this area", text: "Click a segment to set 1 to 10." },
    { sel: "#btnAddGoal", title: "Add a goal", text: "Create a goal in an area of your life." },
    { sel: "#goalViewSwitch", title: "Goal view", text: "Switch between cards and the goal map." },
    // appearance menu
    { sel: ".ap-sw", title: "Colour style", text: "Click to try it right away." },
    { sel: "#apUrl", title: "Your own picture", text: "Paste a link to a public picture. Use the image address, not the page address." },
  ];
});
