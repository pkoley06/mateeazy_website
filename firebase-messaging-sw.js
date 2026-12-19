/*
 * Browser push for mateeazy.in. The page registers this worker with its public
 * Firebase settings in the query string, so nothing is hard-coded here.
 * The server sends a notification with a link; Firebase draws it while no tab
 * is focused, and clicking it opens that link.
 */
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js');

const params = new URL(self.location.href).searchParams;
firebase.initializeApp({
  apiKey: params.get('apiKey'),
  projectId: params.get('projectId'),
  messagingSenderId: params.get('messagingSenderId'),
  appId: params.get('appId'),
});
firebase.messaging();
