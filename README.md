# Contactly — Contact Management System

A frontend-only contact manager built with HTML, CSS, vanilla JavaScript and browser storage. It requires no database, PHP, Firebase, API or backend.

## Run locally
1. Extract `contact-management-system.zip`.
2. Open the folder in Visual Studio Code.
3. Install the **Live Server** extension if it is not already installed.
4. Right-click `index.html` and choose **Open with Live Server**.
5. Register an account, then sign in.

You can also serve the folder with any static local web server. Avoid opening files directly with `file://`; use Live Server so page navigation and browser storage behave consistently.

## Features
- Account registration, login, remember-me session, logout and local password reset.
- Per-account contact records with add, view, edit, delete and favorite actions.
- Search, category filter, sorting, recent contacts and dashboard counts.
- Category creation, renaming and deletion (contacts are reassigned to Others when a category is removed).
- Account profile and password settings, plus account deletion.
- Responsive layout for desktop and mobile.

## Storage and security notes
All information stays in the browser's LocalStorage (and temporary SessionStorage when Remember Me is unchecked). Each contact is associated with a user ID. Clearing browser data removes the saved information. Passwords are stored as plain text for demonstration simplicity; this is **not secure authentication** and must never be used for real accounts or sensitive data. Password recovery is local only and does not send an email.

## Reset demo data
Use browser developer tools → Application/Storage → Local Storage and remove keys beginning with `contactly_`, or clear site data for the local development origin.


## Source-code comments and navigation guide
Each JavaScript module begins with a comment describing its responsibilities and the functions it provides. The HTML pages mark the primary navigation, preferences navigation, main content area, and script loading order. CSS files identify the design or responsive behavior they control. Start reading with `js/storage.js`, then `js/auth.js`, `js/app.js`, and the page-specific JavaScript file.
