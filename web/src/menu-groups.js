export const pictures = {
    home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
    inbox: "M3 13l3-9h12l3 9v7H3zM3 13h5l1.5 3h5L16 13h5",
    board: "M3 4h5v16H3zM10 4h5v11h-5zM17 4h4v7h-4z",
    page: "M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7",
    message: "M3 5h18v12H9l-5 4v-4H3z",
    search: "M4 11a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M21 21l-5-5",
    people: "M5.5 8a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.5c2.2.8 3.5 2.8 3.5 5.5",
    tag: "M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9zM6.8 8a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0 -2.4 0",
    book: "M4 4h7a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-5a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h5z",
    pen: "M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4",
    bolt: "M13 2L4 14h7l-1 8 9-12h-7z",
    bell: "M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
    phone: "M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z",
    person: "M8 8a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7",
    box: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
    star: "M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z",
    sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M7 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0",
    clock: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M12 7v5l3.5 2",
    chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
    disk: "M4 4h13l3 3v13H4zM8 4v5h7V4M8 20v-6h8v6",
    dot: "M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0",
};

const groups = {
    "/today": ["", "home"], "/inbox": ["Work", "inbox"], "/board": ["Work", "board"],
    "/tickets": ["Work", "page"], "/conversations": ["Work", "message"], "/search": ["Work", "search"],
    "/assignments": ["Work", "people"], "/tags": ["Work", "tag"], "/saved-replies": ["Answers", "message"],
    "/articles": ["Answers", "book"], "/help": ["Answers", "book"], "/request-form": ["Answers", "pen"],
    "/status": ["Service", "bolt"], "/announcements": ["Service", "bell"], "/on-call": ["Service", "phone"],
    "/teams": ["People", "people"], "/contacts": ["People", "person"], "/equipment": ["People", "box"],
    "/ratings": ["People", "star"], "/rules": ["Manage", "sliders"], "/macros": ["Manage", "bolt"],
    "/targets": ["Manage", "clock"], "/reports": ["Manage", "chart"], "/backup": ["Manage", "disk"],
};

export const brandPicture = "inbox";

export function groupMenu(menu) {
    const result = [];
    const byTitle = new Map();
    const workOrder = ["/tickets", "/search", "/board", "/assignments", "/tags"];
    const orderedMenu = [...menu];
    const workEntries = menu.filter(({ to }) => workOrder.includes(to));
    workEntries.sort((a, b) => workOrder.indexOf(a.to) - workOrder.indexOf(b.to));
    let nextWorkEntry = 0;
    for (let index = 0; index < orderedMenu.length; index += 1) {
        if (workOrder.includes(orderedMenu[index].to)) orderedMenu[index] = workEntries[nextWorkEntry++];
    }
    for (const entry of orderedMenu) {
        const [title, picture] = groups[entry.to] ?? ["More", "dot"];
        let group = byTitle.get(title);
        if (!group) {
            group = { title, entries: [] };
            byTitle.set(title, group);
            result.push(group);
        }
        group.entries.push({ ...entry, picture });
    }
    return result;
}
