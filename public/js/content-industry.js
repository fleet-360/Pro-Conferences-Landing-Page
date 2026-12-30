/*
 * "MEP" — 19.1.2027, Google Meet. Served at / (public/index.html).
 * The page has its own texts; the server loads this file (on top of content.js) for the
 * emails, the registrant list on the main site (which tells the CRM) and the reminders.
 */
(function (C) {
  C.eventKey = "mep-2027-01"; // registrant list key: apart from the 15.12 conference ("industry"), so its registrants get no MEP reminders
  C.eventName = "MEP";
  C.hero.title = "MEP";
  C.site.url = "https://industry-ai.pro-algo.com/";
  C.emailTemplate = "industry-email.html"; // manager's design (lib/), used for the confirmation and reminders
  C.contact.items[2] = { icon: "web", label: "אתר", value: "pro-algo.com", href: "https://pro-algo.com" };

  var values = { place: "אונליין ב-Google Meet", date: "יום שלישי, 19.1.2027", time: "10:00–13:00" };
  C.details.forEach(function (d) {
    d.value = values[d.key];
  });

  // The Meet meeting is created once by hand in office@'s Google Calendar, with access set to "Open".
  // Paste its link here (or set MEET_URL_MEP in .env / Vercel, which wins).
  C.meet = {
    env: "MEET_URL_MEP", // own variable: MEET_URL may still hold the 15.12 meeting
    url: "https://meet.google.com/xva-uoqb-sny",
    organizer: "office@pro-algo.com",
    // Israel time (UTC+2 in January)
    start: "2027-01-19T10:00:00+02:00",
    end: "2027-01-19T13:00:00+02:00",
    button: "הצטרפות לכנס ב-Google Meet",
    calendarButton: "הוספה ליומן Google"
  };

  C.rsvp.notify.subjectYes = "נרשם/ה לכנס {name}";
  C.rsvp.notify.subjectNo = "נרשם/ה לכנס {name} (לא יגיע/תגיע)";

  // Everyone who registers gets this — with the Meet link and a calendar invite
  C.rsvp.confirmation.subject = "נרשמת לכנס {title} — 19.1, 10:00";
  C.rsvp.confirmation.heading = "איזה כיף, נרשמת בהצלחה!";
  C.rsvp.confirmation.text =
    "שמחים שנרשמת לכנס {title}. הכנס יתקיים {date} בשעות {time}, אונליין ב-Google Meet. כפתור ההצטרפות וכפתור ההוספה ליומן נמצאים כאן למטה.";
  C.rsvp.confirmation.placeLabel = "איפה";
  C.rsvp.confirmation.footer = "לשאלות אפשר ליצור איתנו קשר:";

  // Sent at 08:00 Israel time on each date. Same layout as the confirmation email.
  C.reminders = [
    {
      date: "2027-01-17",
      subject: "תזכורת: הכנס {title} ביום שלישי, 19.1",
      heading: "נתראה ביום שלישי!",
      text: "רצינו להזכיר שהכנס {title} יתקיים {date} בשעות {time}, אונליין ב-Google Meet. הקישור להצטרפות נמצא כאן למטה."
    },
    {
      date: "2027-01-18",
      subject: "מחר: הכנס {title} — 10:00",
      heading: "נתראה מחר!",
      text: "מחר בשעה 10:00 מתחיל הכנס {title}, אונליין ב-Google Meet. שמרו את הקישור להצטרפות שכאן למטה."
    },
    {
      date: "2027-01-19",
      subject: "היום ב-10:00: הקישור לכנס {title}",
      heading: "הכנס מתחיל היום ב-10:00",
      text: "בעוד שעתיים מתחיל הכנס {title}. לחצו על הכפתור כדי להצטרף ל-Google Meet. מומלץ להיכנס כמה דקות לפני."
    }
  ].map(function (r) {
    return Object.assign({}, C.rsvp.confirmation, r);
  });
})(window.SITE_CONTENT);
