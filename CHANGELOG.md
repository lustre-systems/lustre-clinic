# Changelog

What changed for the clinic in each release. Versions match the release tags
(`vX.Y.Z`). The number says how big the change is. Any of them can be a new APK
or an over-the-air update. Dev-track tags (`dev-v*`) are not
listed.

## [Unreleased]

- Anything a patient has to do before a procedure can now be tracked: a blood test, an X-ray, another doctor's clearance, a signed form. Each one is Pending until the patient is told, Requested once they are, and Done when it is back, with the date, which phone did it, and a short note if you want one. In Settings › Procedures & prices, "Needed before it" lists what a procedure needs, and booking or planning it adds those to the patient. More can be added for one patient from their record.
- Reminders now has two lists. Visits is the reminders as before. Requirements shows who still has to be told, with a WhatsApp button that opens the message already written, and who you are waiting on and for how long. The app never sends it for you: opening WhatsApp marks them as requested, and Undo takes that back. The doctor's phone has Reminders too, and opens it on Requirements.
- A visit says what is not done yet: on the day, on the appointment, and when checking the patient in. It is only a warning, and "Check in anyway" is always there. Cancelling a visit, or marking a no-show, clears what the patient was never told about and keeps the rest.
- Settings › Requirements turns names off without touching old records, and changes the WhatsApp message.
- The card for the next patient on the Day tab now says what they are in for next to how long until they are due.
- On an unfolded foldable or a tablet, the app now uses the whole screen. The day and the patients stay on the left, and what you tap opens in a card on the right: an appointment with the last visits and check-in, a booking, a payment, or a patient's record. The tabs float by your thumb on a foldable and along the bottom, with their names, on a tablet.
- On those screens, Stats shows a full-width chart, twelve months at a time on a tablet lying down, and a new card with who still owes money. Tap Revenue and then Cost to see both on the chart, with the profit between them, or switch to a table of the last twelve months.
- On those screens, Settings and the page you open from it use the whole screen, and working hours are edited next to the week. On a tablet the doctor also sees the patient's answers to the clinic's questions.
- Folding or unfolding keeps what is open and anything half-filled, and tapping another row while something is unsaved says so instead of losing it. Tablets can be used in landscape. Phones stay in portrait and look the same as before.
- Folding and unfolding fades to the new layout instead of showing the old one stretched, and words no longer lose their ending afterwards.
- "Which tooth?" is now a drawing of the mouth instead of a grid of codes. Tap a tooth, or slide a finger across them, and the code and its full name show in the middle; "Continue with UL6" confirms it. An Adult / Baby switch changes to the baby teeth. The patient's right is always on the left of the screen, in Arabic too.
- Finished actions now answer back: a check draws itself in the message, or on the sheet that closes a visit, with a short soft sound. Something that fails gets a different mark and a lower sound. The sounds follow the phone: on silent or vibrate, there are none. The sounds need the new APK.
- The phone's back button works again on Android 13, 14 and 15. It did nothing there: not on a sheet, a patient's record or any other page. This needs the new APK.
- Lustre can now connect to the clinic by itself, without the separate Tailscale app. It is off until we turn it on for each phone, and the Tailscale app keeps working until then. This needs the new APK.
- If Lustre's own connection stops working on a phone that still has the Tailscale app, the phone goes back to Tailscale by itself. This needs the new APK.
- A role code can now also connect a new phone to the clinic, so setting one up is a single scan. Withdrawing a phone's role disconnects it from the clinic's network too.
- An urgent update, such as a security fix, can now be required: the app stops on "Update the app to keep going" until it is installed.

## [1.13.1] - 2026-12-18

- "Use this phone only" and restoring from Google Drive work again. In 1.13.0 they did nothing on a phone, and the clinic already on it was not touched.

## [1.13.0] - 2026-12-18

- New patient has a "Let the patient fill this in" button. The desk hands the phone over, and the patient answers one question per screen, in Arabic or English: name, phone, age, gender and the clinic's questions, skipping any they like. While the patient has the phone, the tab bar is hidden and the back button does nothing. To get the phone back, the desk presses and holds the button at the bottom of the thank-you screen, or the small lock at the top while a question is still open. Then the desk checks every answer, sees which ones were skipped, and is warned if the phone number is already on file (update that record, or save as new). Nothing is saved until Save. A patient's record whose clinic questions have gaps offers the same button, and asks only the missing questions.

- The "Scan your role code" screen now has a "Change server address" button, and the back button goes there too, so a phone that joined the wrong server is no longer stuck. A phone whose role was withdrawn stays refused if it reconnects to the same clinic.

- Settings has a new FAQ under Help: short answers to everyday questions, like booking a walk-in, partial payments, lab work and reminders. It opens on the questions for this phone's role (doctor or secretary), can show everyone's, and has a search that works in English and Arabic.

- The clinic server can now hold a license. Once licensing is switched on for a clinic, a server without a license refuses the app until one is applied, and after it ends the clinic becomes view-only: records, search and export keep working, but booking, check-in, payments and edits are refused until it is extended. Nothing is ever deleted or hidden. Licensing stays off for every clinic until it is turned on.
- After an update, the app opens once with a short "What's new" walkthrough of what changed for this phone's role, with a link to the matching FAQ answer. It can be opened again from Settings › Help › What's new. A new install doesn't show it.

- When the clinic's license is needed, the doctor's and admin's phones show "Activate the clinic's license", where they scan the license code or type the key. A wrong, ended or older key says exactly what is wrong with it. The desk's phone shows "Waiting for the doctor" and opens the app by itself once it is activated. A phone too old for the clinic's server is asked to update before anything else; this check applies even while licensing is off, so the minimum version can be raised before licensing is switched on. Apart from that, none of this shows while licensing is off, or on a clinic kept on one phone.

- In the 30 days before the license ends, the Day screen shows how many days are left, with Extend on the doctor's and admin's phones. Once it has ended the app is view-only: booking, check-in, payment and edit buttons are greyed and say why when tapped, while opening records, search and export keep working. Settings → License shows the end date, the clinic ID to quote when asking for a code, and the history, and takes a new code by scan or key.

- Stats has a Cost card that leads with the total, shows one bar split by cost, and lists procedure costs and each expense category with its amount and share, with "Add expense" to enter the lab bill (or rent, salaries, any category the clinic adds) for a month: category, month, amount, an optional branch and a note. Two bills in the same category and month are fine. Expenses are never deleted, only deactivated. They come off the profit in This month, This year and All time; Today and This week leave them out and say so, because a monthly bill can't be split into days. An expense tagged to a branch counts for that branch; one without a branch stays a separate "Clinic-wide" line and is not split. Categories can be deleted from the form (Edit next to Category): a deleted one leaves the list but stays on the expenses already filed under it, and its name can be used again. The demo clinic comes with six months of rent, salaries, supplies and lab bills, including this month's, so its Cost card and branch figures show expenses straight away.

- A clinic kept on one phone no longer skips its next Google Drive backup if the app is closed while a backup is uploading, and opening another clinic during an upload no longer leaves the old clinic's copy looking like the newest backup.

- Stats' Branches card shows each branch's bar side by side for every day, week, month or year, each starting from zero, with a scale. Clinic-wide costs hang below the line, and a branch that lost money dips below it. Under the chart, a list that adds up: each branch's profit, working days and profit per working day, then the Clinic-wide costs, then the total. Tap a bar and the list shows that point. The card follows whichever figure is picked above (profit, revenue or cost) and works with any number of branches. The FAQ has two new answers, on adding an expense and comparing branches, and What's new on the doctor's phone shows them.

- A clinic kept on one phone is now encrypted, on the phone and in its Google Drive backups, and has a recovery code that opens both. A banner on the Day screen and in Settings asks the doctor to write the code down, then to type one group of it back to check it was copied right. It stays until they do. Settings › Recovery code shows it again after the phone's own PIN or fingerprint. Restoring a backup on a new phone asks for the code, and the new phone then keeps that same code. If a phone ever loses its key, the app asks for the code once and everything opens as before. Nothing is lost. The first launch after the update encrypts the clinic already on the phone, and older backups still restore.

## [1.12.0] - 2026-11-30

- Every patient now belongs to a branch. Existing patients were given the branch of their latest visit, or of their latest booking if they never came in; patients with no appointments at all show "No branch". A new patient starts on the branch the clinic is working at today, and the branch can be changed on Edit patient. The branch shows under the patient's name on their record. A clinic with only one branch never sees any of this: new patients go on that branch by themselves.

- The Patients list can be filtered by branch (including "No branch") and by procedure, for example to find everyone still carrying the placeholder procedure from the migration. Both filters work together with the search.

- The tooth picker shows every tooth again. The lower right teeth were cut off below the list and could only be reached by searching for them.

## [1.11.0] - 2026-11-02

- A clinic kept on one phone backs itself up to Google Drive. Settings → Backups links the phone's Google account; a copy then goes to a hidden folder in it once a day when the clinic has changed, and the last 14 are kept. The same screen has Back up now, restores any backup, deletes them all, and unlinks. The card at the top of Settings shows the backup status, and a warning over the day and in Settings says when backups are off, need a new sign-in, or are behind. On a new phone or after reinstalling, "Restore from Google Drive" on the "Connect to the clinic" screen brings the newest one back. The backups do not show in Drive and can only be restored from the app. This needs the new APK.

- A clinic kept on one phone now saves into a database on the phone instead of rewriting one big file on every change, so saving stays quick as the clinic grows. A phone already using it moves over by itself the next time the app opens, with nothing to do.

- A booking made after the clocks go back, for the last hour of the day they changed, now gets a reference with that day's date instead of the next day's.

- The "Last done" button moved from the top centre of the day view to just before the date.

## [1.10.2] - 2026-10-31

- The WhatsApp button on a patient's record now asks whether to open WhatsApp or WhatsApp Business, instead of choosing from the branch. If the one you pick can't open, the app says so.

## [1.10.1] - 2026-10-23

- The doctor can now choose several next procedures on a visit, not just one: "Add next procedure" adds another, tapping one changes it and × removes it. All of them go onto the patient's next booking together.
- A saved next procedure that is a variant now reads in full ("Extraction · Surgical") when the visit is opened again, not just "Surgical".
- If the booking that took the next procedures is cancelled or marked a no-show, the visit no longer says they are on the patient's next booking. They are offered again the next time the patient is booked.

## [1.10.0] - 2026-10-22

- A new "Last done" button (the clock with a turning arrow) at the top centre of the day view lists what was done on this phone, newest first: bookings, moves, cancellations, no-shows, check-ins, finished visits, saved procedures, payments, patients added or edited and old visits. It is on every phone, the doctor's included. Right after each save, and when the day view opens with something new, the button briefly spells out the last thing done, for example "Arrived Nour". Tapping a line opens that booking, visit or patient. Only saves that went through are listed. The list stays on the phone, holding the last 30 actions from the past 7 days.
- The Money tab is now Stats, and only the admin's phone has it. It charts profit, revenue, cost or new patients over the last days, weeks, months or years, shows profit split by branch, and how people paid. The secretary's "Who owe" list moved to the Patients tab: the list can be shown as Recent, Alphabetical or Who owes, and Who owes shows the total owed, largest balance first, and can be searched. Profit is revenue less what each procedure costs the clinic, which the admin sets per procedure in Settings → Procedures; visits recorded before a cost was set count as costing nothing.
- Cancelled appointments no longer show on the day view, for the desk or the doctor, so the day only lists appointments that are actually happening. Their slot shows as free and can be booked. They are still listed on the patient's record.
- When editing a visit, the doctor can choose a next procedure (and its tooth): what the patient should have done next time. If the patient already has a booking coming up, it's added to the earliest one. If not, the next time the desk books them the booking opens with it already filled in.

## [1.9.0] - 2026-10-10

- The reminder alarm's Snooze is now "Done for today": it stops the alarm for the rest of the day on both desk phones, even with the app closed, and it starts again tomorrow. The Reminders tab has the same button, and "Turn back on" if it was pressed by mistake.
- With the app in Arabic, the short messages at the top of the screen after booking, moving, checking in, marking a no-show, finishing a visit or adding a procedure category now show in Arabic. They used to stay in English because they included the patient's name.
- At some phone display sizes, the days in the calendar (the day view's calendar and the Old visit date picker) slipped out from under the weekday letters, so a date sat under the wrong day of the week. The days now line up at every display and font size.
- Editing the payment on a visit that was already checked out works again. Full, Half and Nothing now mean paid in full, half the bill paid and unpaid, so a visit can be moved between any of them, including back down from paid in full. Before, on a visit that was already paid, all three left the amount where it was. The patient's balance follows the edit. A visit priced in pounds and piastres keeps its exact amount when the payment isn't touched, and the paid amount still can't go above what the visit charges.
- When editing a checked-out visit, how it was paid can be changed without changing the amount: the payment screen now opens on the method the visit was actually paid by (it used to always show Cash), and picking another one, say Card instead of Cash, re-records what was paid that way. The balance doesn't change, and the money screen's split by method follows. A visit paid in two ways can be put all onto one.

## [1.8.1] - 2026-10-06

- Bookings and times now always use the clinic's time, even on a phone whose time zone or clock is set wrong, so a 5:30 booking no longer lands at 6:30.

## [1.8.0] - 2026-10-02

### Added

- The app works for clinics that aren't dental. Settings → Clinic → Clinic type is Dental or General. A General clinic is never asked for a tooth: adding a procedure goes straight to the list, no procedure requires one, the "Needs a tooth" switch and TOOTH tags are hidden, and visits and bookings no longer say "No tooth assigned" under lines without a tooth. Each procedure keeps its own tooth setting, so choosing Dental again brings the dental flow back as it was. Visits recorded with a tooth keep it. Every clinic starts as Dental.
- A power cut no longer takes the schedule with it. While the clinic computer is reachable, each phone keeps a copy of today's and tomorrow's appointments, updated every 10 minutes and a few seconds after any booking change. When the connection drops, the "No connection to the clinic" screen shows that copy under Try again: time, patient, phone number, what they're booked for and their status, marked with when it was saved. It is read only. Nothing can be booked or changed from it, and anything booked after it was saved isn't on it. It stays on the phone even if the app is closed or the phone restarts.
- A clinic without a computer to run the server can use the app on one phone. On the "Connect to the clinic" screen, "Use on this phone only" keeps the whole clinic on that phone: no server, no Tailscale, no role code. The phone can book, check in, take payments and set the clinic up, and it starts with one branch called Main, open 10 am to 8 pm every day but Friday, which Settings can change. There is no Doctor/Secretary view switch: the phone always opens on the desk's day, and Settings drops everything about servers and roles (connection status, Re-probe, Scan a role code, Phones & role codes, Backups), so the fourth tab is just Settings. Each change is saved on the phone before the app shows it as done. Nothing leaves the phone and there are no backups, so uninstalling the app or losing the phone loses the records. Settings → "Connect to a server" goes back to the setup screen and keeps the phone's clinic for later. A phone already connected to a server gets there through Settings → App → "Disconnect from server", which forgets the server and the phone's role on it.

### Changed

- The Lustre logo in the app is the approved new one: the L has a small cut in its foot, the letters are redrawn, and the welcome screen's logo reads CLINICS. The app icon is unchanged.

### Fixed

- The doctor's day on any date but today showed every appointment as Booked, even ones that were done, cancelled or no-show. Each row now shows what actually happened.
- On the day view, the doctor's rows and the desk's rows for a past day show their status as a small coloured badge, the same one the patient's record uses, instead of a plain word.
- An appointment's status now uses the same words on every screen. A finished visit says Done in the patient's history too (it said Came), and the desk's chip says At the desk and In the chair in full. A checked-in patient on the saved offline schedule says Checked in, since that copy can't tell who is in the chair.

## [1.7.1] - 2026-09-29

### Changed

- When saving a patient fails, the message saying why stays pinned to the top of the screen while you scroll down to Save, instead of scrolling away.
- The Patients list now shows every patient, not only the 25 newest: more load as you scroll down, and searches go past 25 results the same way. If the next batch can't load, the patients already shown stay on screen with a Try again button.
- The calendar slides between months. The month follows your finger as you swipe, then the next or previous month slides in from the side you swiped toward; a short swipe springs back to the month you were on. The arrows use the same slide, and in Arabic it goes the way the arrows point.
- Settings → Reminders sets "Remind before" in days (1 day, 2 days, up to 7) instead of hours. A setting made in hours shows as the nearest day.

### Fixed

- The secretary can now correct a patient's ref (for example an old card typed as 719 that should be 713). Before, only the doctor could. Every correction is still recorded with the role that made it.
- At the "Notify me at" time the daily reminder now brings up everyone who needs a reminder today, all at once. It used to leave out the patients whose reminder wasn't due yet, so a 5 pm notify time with evening patients tomorrow first went off at 8 pm, and each repeat added one more. Before the notify time, the list still shows only the reminders already due.

## [1.7.0] - 2026-09-27

### Added

- Phone roles by QR code. An admin makes a code in Settings → Phones & role codes, and the phone that scans it (Settings → Scan a role code) gets that role; switching roles in Settings is gone. The first admin code is printed by the server (`grant admin`). Codes work once, for 30 minutes, and the admin can withdraw them, which shuts out the phone that used one. Phones without a code keep working until the admin turns on "Every phone needs a role code". A code can also be scanned with any phone's camera: it opens a page on the clinic server with the app to download and an Open in Lustre button that hands the app the code, so a new phone gets the app and its role from one scan. A newly installed Lustre opens on "Scan your role code" and does nothing else until it has one; phones that already had Lustre keep working as before. When a phone scans a new code, its old one stops working. Withdrawing a phone's code shuts it out straight away. The admin's list only shows codes still waiting and phones using theirs: withdrawn and replaced codes, and codes left unused for 30 minutes, are deleted. Lustre is no longer included in the phone's Google backup, so a phone set up from a backup has to be given a code like any new phone. Needs the new APK, for the camera.
- Settings → Reminders has a "Ring like an alarm" switch, off unless you turn it on. When it's on, this phone's daily reminder rings like an alarm clock: it keeps ringing and vibrating at the alarm volume, even on silent, and fills the lock screen until you tap Snooze or Open reminders. Open reminders goes straight to the list of who to remind. It rings again at the next "Repeat every" until the list is cleared.

### Changed

- The doctor's phone no longer shows payments, balances, the Money tab, or what past visits cost, and the server refuses them to it. The doctor still prices the visit in front of them and checks the patient out, but can't reopen a finished visit. The admin's phone can switch between the doctor's day and the desk's day in Settings, and keeps everything either way.
- Only the admin can change how the clinic is set up: procedures and prices, patient fields, branches, working hours, clinic details and the backups link. The server refuses them to other phones.
- Reminders are only on the secretary's phone. The doctor's and the admin's phones no longer show the Reminders setting or the daily reminder notification.
- The daily reminder checks with the clinic computer just before it goes off, and stays quiet if the list has already been cleared or dismissed for the day, even from the other phone. Tapping it opens the list of who to remind.
- Settings → About opens a page with the version, APK and update details, which used to sit under Settings → App. The language switch is now on the Settings page itself, so it takes one tap, and Settings → App shows only the server connection.
- Once Google Drive is linked, tapping Backups in Settings opens a page showing whether backups are up to date, when the last one ran, and which Google account the copy goes to, with a Change account button. Until Drive is linked, it still opens the sign-in.
- The warnings about the phone's time zone or clock being wrong, and about notifications being off, can be closed with the X. They come back after 4 hours if the problem hasn't been fixed. The time warning no longer tells you to turn on automatic date and time, which set some phones an hour out.

## [1.6.3] - 2026-09-27

### Changed

- Updates arrive without closing the app. The phone downloads a new version quietly while it's open and switches to it the next time you come back to the app: from WhatsApp, from the lock screen, or opening it again after swiping it away. An update that finishes downloading within seconds of opening the app is switched to straight away, instead of waiting for the next time. An update that finishes downloading within seconds of opening the app is switched to straight away, instead of waiting for the next time.

## [1.6.2] - 2026-09-27

### Added

- Swiping left or right on the calendar moves to the next or previous month, the same way the arrows do, in Arabic as well as English.
- Reminder messages can name the appointment's branch (`{{branch}}`) and quote its reference (`{{ref}}`).

### Changed

- The appointment sheet is redesigned: the patient's number instead of the booking code, a lab panel with a Mark lab arrived button, and big Reschedule, No-show and Cancel buttons.
- More icons across the app: payment methods, action buttons, menu items and empty screens. Lab work still out is a small flask on the day list.
- Less repeated text: fewer hints and notes in booking, payments, settings and setup, and visit totals show once.

### Fixed

- In Arabic, the screens, sheets, toasts and messages that still showed English are now in Arabic, and so is the daily reminders notification.
- In Arabic, phone numbers keep the + in front, lines that start with a patient's name or a procedure read right to left, and "before this" and "after this" point the right way.
- Counts in Arabic read correctly: "4 أيام", not "4 يوم".
- The language setting's note says what it changes. It no longer mentions printed receipts or a per-patient language.
- Reminder messages built from the Settings chips reached patients with `{name}`, `{time}` and the like still in them. The chips now insert tokens the reminder fills in, messages already saved the old way are filled in too, and the preview shows exactly what the patient will get.
- The closed-day message points to Settings → Working hours, the screen's real name.
- The Lustre logo in the Settings header no longer reads backwards in Arabic.

## [1.6.1] - 2026-09-26

### Changed

- The app switches to a downloaded update by itself when it's opened again after being away for 5 minutes or more, and looks for new updates then too. Closing and reopening it is no longer needed.

## [1.6.0] - 2026-09-26

### Added

- Searching for a patient who isn't registered offers to register the typed name or number.
- A booking can be marked as needing lab work. The day shows "Lab pending" until it's marked back, and its reminder warns while the lab work isn't back.
- The clinic chooses in Settings whether a patient's age and gender are required.
- When the doctor finishes a visit, the app asks whether to edit its procedures before sending the patient to the desk.
- Tapping the Next-up card opens the appointment, with cancel, no-show and reschedule.
- The day warns when the phone is blocking the app's notifications, with a button to the app's Android settings.
- A bigger update shows a download screen and restarts the app by itself, instead of waiting for the app to be closed and opened again.

### Changed

- What an old patient owes no longer needs a cutoff date and branch set first. It's dated on the day they're registered.

### Removed

- Previous procedures can no longer be added from the patient editor or when registering an old patient. Past work is entered as an old visit from the patient record, at any time.
- The "Old patients" cutoff date and branch in Settings → Clinic.

### Fixed

- A price changed while booking or rescheduling is kept, and billed at check-in, instead of going back to the catalogue price.
- Patients saved with an age of 0 now have no age.
- Each "Report a problem" now reaches the operator as its own alert, not only the first one.
- A phone whose clock is wrong still gets check-in and "coming to the desk" notifications, and its timers, wait counters and today's date follow the clinic's clock.
- A backup that is cut off or fails its check is never kept as a good copy.

## [1.5.1] - 2026-09-24

### Added

- The app warns when a phone's clock or time zone doesn't match the clinic's, with a button to Android's date and time settings.

### Fixed

- The booking flow, the empty day and the calendar's day summary are now in Arabic.
- WhatsApp opens in the regular app when a branch hasn't picked one.

## [1.5.0] - 2026-09-24

### Added

- The secretary is notified when the doctor finishes a visit.
- The doctor is notified when a patient checks in.
- The doctor can finish a visit from the notification, without opening the app.
- Each branch chooses whether reminders open WhatsApp or WhatsApp Business.
- Checkout shows the discount on the amount due, as a percentage of the procedure total, and each discounted procedure shows its usual price.
- Add and edit patient notes from the patient editor.
- Booking and old-visit steps animate between each other. Toasts swipe away more smoothly.
- The phones stay in sync live: the day and patients screens update as the other phone makes changes, and a phone that reconnects catches up on what it missed.

### Changed

- Checkout no longer has a discount field. It shows a read-only hint instead.
- Times follow the app's language by default.
- Removed the "legacy" badge from the patient header.

### Fixed

- The visit screen, the money page's "Outstanding" and the discount's minus sign are correct in Arabic.
- Latin patient names stay at the start of the row in Arabic.

## [1.4.1] - 2026-09-23

### Added

- Follow-ups for previous procedures entered on a patient.

## [1.4.0] - 2026-09-23

### Added

- Record a visit that happened on a day already past.
- Add a patient's previous procedures from the patient editor, with a date picker.
- Several patients can share one phone number.
- A patient's number can be corrected from the record editor.
- Edit the visit note from the visit screen.

### Changed

- A patient's age is required.

### Fixed

- A second tap on any save button no longer sends the save twice.
- A tap opens exactly one pane, whatever opened it.

## [1.3.4] - 2026-09-22

### Fixed

- Tapping a number field selects its value, including planned procedure prices.

## [1.3.3] - 2026-09-22

### Fixed

- The patient record, the tab strip, the chair readout and the payment confirmation display correctly in Arabic.
- The keyboard closes when a patient is opened from search.

## [1.3.2] - 2026-09-22

### Added

- Delete a visit, a payment or a patient.

### Fixed

- Handing over the chair works when a visit has been deleted.

## [1.3.1] - 2026-09-22

### Fixed

- A booked row on the patient record opens its booking page.
- The day, money and settings screens are fully in Arabic.

## [1.3.0] - 2026-09-22

### Added

- A banner on the home screen announces a new version. It can be dismissed.

## [1.2.0] - 2026-09-22

### Added

- Arabic throughout the app, with a localized time wheel.
- Backups to the doctor's own Google Drive, linked from the phone, with an alert when Drive needs a new sign-in.
- An old patient keeps the number on their paper file.

### Changed

- Changing the reminder lead time moves reminders that are already booked.

## [1.1.0] - 2026-09-21

No changes for the clinic.

## [1.0.0] - 2026-09-20

The first release at the clinic.

- The day view: booking, walk-ins, check-in, the chair and checkout, for two branches.
- Patients: registration, search, the record and its visit history.
- Procedures and prices from the clinic's catalogue, with partial payments and balances.
- Daily reminders that open WhatsApp for each patient.
- Settings for working hours, branches, procedures and reminders.
- Runs on the clinic's own server over Tailscale, with over-the-air updates.

[Unreleased]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.13.1...HEAD
[1.13.1]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.13.0...v1.13.1
[1.13.0]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.12.0...v1.13.0
[1.12.0]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.11.0...v1.12.0
[1.11.0]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.10.2...v1.11.0
[1.10.2]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.10.1...v1.10.2
[1.10.1]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.10.0...v1.10.1
[1.10.0]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.9.1...v1.10.0
[1.9.1]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.9.0...v1.9.1
[1.9.0]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.8.1...v1.9.0
[1.8.1]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.8.0...v1.8.1
[1.8.0]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.7.2...v1.8.0
[1.7.2]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.7.1...v1.7.2
[1.7.1]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.7.0...v1.7.1
[1.7.0]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.6.3...v1.7.0
[1.6.3]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.6.2...v1.6.3
[1.6.2]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.6.1...v1.6.2
[1.6.1]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.5.1...v1.6.0
[1.5.1]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.4.1...v1.5.0
[1.4.1]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.3.4...v1.4.0
[1.3.4]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.3.3...v1.3.4
[1.3.3]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.3.2...v1.3.3
[1.3.2]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.3.1...v1.3.2
[1.3.1]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/Youssef-codin/lustre-clinic/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/Youssef-codin/lustre-clinic/releases/tag/v1.0.0
