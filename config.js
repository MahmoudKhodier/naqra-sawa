/* Public settings for this deployment. Everything here is safe to publish:
   the Supabase anon key is meant to be public — Row Level Security protects the data. */
window.QS_CONFIG = {
  // Public Web OAuth client ID. Set only when Google + manual linking are configured.
  googleWebClientId: '923488462230-2nl6veuv1a9e21japqvhr5fefebre63g.apps.googleusercontent.com',
  supabaseUrl: 'https://ecptsvagvauqpxtapwst.supabase.co',
  supabaseAnonKey: 'sb_publishable_zeF3lqeFoGOLcfZNbeOh3Q_U2CMhTdN', // public publishable key
  vapidPublicKey: 'BIGwBjIV59n6jexg01SBbpqdECX9Km7bzw8WHnI1MjHG3kmfD8tLcnxdiKHT-r4lZwHsXwz1IEfSFNjd24YZwf8', // push reminders in the installed web app (the private key lives only in the notify function's secrets)
  siteUrl: 'https://mahmoudkhodier.github.io/naqra-sawa/', // the public site: links shared from the Android app point here
  apkUrl: 'https://github.com/MahmoudKhodier/naqra-sawa/releases/download/android-latest/naqra-sawa.apk',
  storageLimitMB: 1024, // free Supabase plan: 1 GB of file storage
};
// Optional: a free Google Books API key (console.cloud.google.com → APIs → Books API) for book search.
window.QS_CONFIG.googleBooksKey = 'AIzaSyAthYzhceURyYz4gkUJ-BYevls22TOJUoo';
