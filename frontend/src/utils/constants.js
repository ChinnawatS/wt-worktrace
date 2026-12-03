export const STATUSES = ['Complete', 'In Process', 'Pending', 'Not Started', 'Canceled'];
export const CATEGORIES = ['Feature','Enhancement','Bug','Refactor','Migration','Support','Docs','Training','Meeting','Deploy'];
export const PROJECTS = ['CDS', 'TSS'];
export const PCT = { Complete: 100, 'In Process': 50 };
export const statusClass = (s) => 'st-' + (s || '').toLowerCase().replace(/\s+/g, '-');
