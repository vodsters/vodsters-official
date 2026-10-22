import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

export type Lang = "en" | "es";

const STORAGE_KEY = "vodsters.lang";

const en = {
  // Generic
  "common.cancel": "Cancel",
  "common.save": "Save",
  "common.saving": "Saving…",
  "common.edit": "Edit",
  "common.delete": "Delete",
  "common.report": "Report",
  "common.reply": "Reply",
  "common.signIn": "Sign in",
  "common.logOut": "Log out",
  "common.loading": "Loading…",
  "common.showMore": "Show more",
  "common.showLess": "Show less",
  "common.more": "...more",
  "common.close": "Close",
  "common.uploadFile": "Upload file",
  "common.title": "Title",
  "common.description": "Description",
  "common.category": "Category",
  "common.thumbnail": "Thumbnail",
  "common.details": "Details",
  "common.tryAgain": "Try again",

  // Top bar
  "top.searchPlaceholder": "Search...",
  "top.searchAria": "Search videos and channels",
  "top.search": "Search",
  "top.closeSearch": "Close search",
  "top.whatIsVodsters": "What is Vodsters?",
  "top.aboutShort": "About",
  "top.upload": "Upload",
  "top.accountMenu": "Account menu",
  "top.myChannel": "My Channel",
  "top.myVideos": "My videos",
  "top.whiteMode": "White mode",
  "top.on": "ON",
  "top.off": "OFF",
  "top.language": "Language",

  // Welcome dialog
  "welcome.title": "Welcome to Vodsters!",
  "welcome.srDescription": "A welcome message from the founder of Vodsters.",
  "welcome.p1":
    "Vodsters is a platform designed to preserve high-quality, human, long-form content creators.",
  "welcome.p2":
    "AI-generated content is flooding the internet, and it's becoming increasingly difficult to compete against low-quality content and bots that publish thousands of videos of all kinds every day.",
  "welcome.p3":
    "That's why we created Vodsters, specifically to preserve human connection and the authenticity of human creators.",
  "welcome.p4":
    "Right now this is an early prototype. It's completely free, there's no monetization yet, and you're seeing it at the very beginning. If you're here, you're early, and that means a lot. Thanks!",
  "welcome.discord": "Join our Discord:",
  "welcome.signature": "Santiago - CEO Vodsters",
  "welcome.contact": "Contact me for feedback or business inquiries at:",

  // Side nav
  "nav.home": "Home",
  "nav.history": "History",
  "nav.subscriptions": "Subscriptions",
  "nav.explore": "Explore",
  "nav.openMenu": "Open menu",

  // Home
  "home.recommended": "Recommended",
  "home.emptyCategoryTitle": "There are no videos in this category yet.",
  "home.emptyCategoryBody": "Be the first to upload one in {category}.",
  "home.emptyTitle": "No videos yet",
  "home.emptyBody": "Be the first to upload one.",
  "home.uploadCta": "Upload a video",
  "home.loadFailed": "Failed to load videos:",

  // Watch
  "watch.play": "Play {title}",
  "watch.tapToUnmute": "Tap to unmute",
  "player.play": "Play",
  "player.pause": "Pause",
  "player.mute": "Mute",
  "player.volume": "Volume",
  "player.seek": "Seek",
  "player.settings": "Settings",
  "player.fullscreen": "Fullscreen",
  "player.speed": "Speed",
  "player.quality": "Quality",
  "player.auto": "Auto",
  "player.normal": "Normal",
  "watch.subscribe": "Subscribe",
  "watch.subscribed": "Subscribed",
  "watch.like": "Like",
  "watch.dislike": "Dislike",
  "watch.moreOptions": "More options",
  "watch.upNext": "Up next",
  "watch.nothingElse": "Nothing else to watch yet.",
  "watch.notLoaded": "This video could not be loaded.",
  "watch.notExist": "This video does not exist.",
  "watch.share": "Share",

  // Share
  "share.title": "Share this video",
  "share.description": "Copy the link or share it straight to an app.",
  "share.linkLabel": "Video link",
  "share.copy": "Copy",
  "share.copied": "Copied",

  // Comments
  "comments.one": "Comment",
  "comments.many": "Comments",
  "comments.addPlaceholder": "Add a comment…",
  "comments.submit": "Comment",
  "comments.signInPrompt": "Sign in to add a comment…",
  "comments.empty": "No comments yet. Be the first to comment.",
  "comments.replyPlaceholder": "Add a reply…",
  "comments.editPlaceholder": "Edit your comment",
  "comments.options": "Comment options",
  "comments.edited": " (edited)",
  "comments.hideReplies": "Hide {count} replies",
  "comments.hideReply": "Hide 1 reply",
  "comments.viewReplies": "View {count} replies",
  "comments.viewReply": "View 1 reply",
  "comments.confirmDelete": "Delete this comment?",
  "comments.confirmDeleteReplies": "Delete this comment and its {count} replies?",
  "comments.confirmDeleteReply": "Delete this comment and its 1 reply?",

  // Notifications
  "notif.title": "Notifications",
  "notif.aria": "Notifications",
  "notif.empty": "No notifications yet.",
  "notif.options": "Notification options",
  "notif.markUnread": "Mark as unread",
  "notif.markRead": "Mark as read",
  "notif.remove": "Remove this notification",
  "notif.commented": "commented",
  "notif.replied": "replied",
  "notif.mentioned": "mentioned you",
  "notif.uploaded": "uploaded",
  "sub.all": "All",
  "sub.none": "None",
  "sub.unsubscribe": "Unsubscribe",

  // Channel
  "channel.videos": "Videos",
  "channel.emptyVideos": "This creator hasn't published any public videos yet.",
  "channel.customize": "Customize channel",
  "channel.addDescription": "Add a description so viewers know what your channel is about.",
  "channel.changeBanner": "Change banner image",
  "channel.changeAvatar": "Change profile picture",
  "channel.notExist": "This channel does not exist.",
  "channel.loadFailed": "Failed to load channel:",
  "channel.chooseImage": "Please choose an image file.",
  "channel.imageTooBig": "Images must be 5 MB or smaller.",
  "channel.avatarUpdated": "Profile picture updated",
  "channel.bannerUpdated": "Banner updated",
  "channel.uploadFailed": "Upload failed",

  // Customize channel
  "customize.title": "Customize channel",
  "customize.name": "Name",
  "customize.namePlaceholder": "Your channel name",
  "customize.handle": "Handle",
  "customize.handlePlaceholder": "yourhandle",
  "customize.handleHint": "3–30 lowercase letters, numbers, dots or underscores. Must be unique.",
  "customize.descriptionPlaceholder": "Tell viewers about your channel",
  "customize.links": "Links",
  "customize.linkPlaceholder": "https://example.com (link {n})",
  "customize.linkAria": "Link {n}",
  "customize.nameRequired": "Please enter a channel name.",
  "customize.saved": "Channel updated",
  "customize.saveFailed": "Could not save your changes.",

  // Search
  "search.title": "Search",
  "search.resultsFor": "Search results for",
  "search.typeTitle": "Type a search",
  "search.typeBody": "Use the search bar above to find videos and channels.",
  "search.noResultsTitle": "No results found",
  "search.noResultsBody": "Nothing matched “{query}”. Try a different search.",
  "search.failed": "Failed to search:",

  // History
  "history.title": "History",
  "history.loading": "Loading your history…",
  "history.signInTitle": "Sign in to see your history",
  "history.signInBody": "Your watch history is private to your account.",
  "history.emptyTitle": "No watch history yet",
  "history.emptyBody": "Videos you play will show up here, most recent first.",

  // Subscriptions feed
  "subs.title": "Subscriptions",
  "subs.loading": "Loading videos from your channels…",
  "subs.signInTitle": "Sign in to see your subscriptions",
  "subs.signInBody": "Follow channels and their latest videos will show up here.",
  "subs.emptyTitle": "No subscriptions yet",
  "subs.emptyBody": "Follow a channel and its newest videos will appear here, most recent first.",
  "subs.browseCta": "Browse videos",

  // Your videos
  "yours.title": "Your videos",
  "yours.signInBody": "Sign in to see the videos you have uploaded.",
  "yours.loading": "Loading your videos…",
  "yours.empty": "You have not uploaded any videos yet.",
  "yours.uploadFirst": "Upload your first video",
  "yours.colVideo": "Video",
  "yours.colVisibility": "Visibility",
  "yours.colDate": "Date",
  "yours.colViews": "Views",
  "yours.colComments": "Comments",
  "yours.uploaded": "Uploaded",
  "yours.processing": "Processing…",
  "yours.failed": "Upload failed — this video is no longer available. Delete it and upload again.",
  "yours.public": "Public",
  "yours.private": "Private",
  "yours.optionsFor": "Options for {title}",
  "yours.visibilityFor": "Visibility for {title}",
  "yours.deleted": "Video deleted",
  "yours.deleteFailed": "Could not delete the video",
  "yours.visibilityUpdated": "Visibility updated",
  "yours.visibilityFailed": "Could not update visibility",

  // Upload / edit dialogs
  "upload.title": "Upload video",
  "upload.dragDrop": "Drag and drop video files to upload",
  "upload.selectFiles": "Select files",
  "upload.checkingLength": "Checking video length…",
  "upload.chooseVideo": "Please choose a video file.",
  "upload.descriptionPlaceholder": "Tell viewers what this video is about",
  "upload.thumbPreview": "Thumbnail preview",
  "upload.readyToPost": "Ready to post",
  "upload.queued": "Queued for processing…",
  "upload.processingPct": "Processing video {pct}%",
  "upload.retryingFrom": "Connection lost — retrying from {pct}%",
  "upload.continuing": "Continuing upload",
  "upload.uploading": "Uploading",
  "upload.post": "Post",
  "upload.posting": "Posting…",
  "upload.posted": "Video posted",
  "upload.saveFailed": "Could not save the video",
  "upload.gone": "This upload can no longer be posted — please upload the video again.",
  "upload.waitProcessing": "Wait until processing finishes to post",
  "upload.updated": "Video updated",
  "upload.updateFailed": "Could not update the video",
  "upload.thumbFailed": "Thumbnail upload failed. Your video was not posted; please retry or remove the selected image.",
  "upload.thumbFailedKeep": "Thumbnail upload failed, keeping the current thumbnail.",
  "upload.minDuration": "Videos must be at least 5 minutes long. Vodsters is for long-form videos.",
  "upload.errLinkExpired": "The upload link expired. Please try the upload again.",
  "upload.errTooLarge": "This file is too large to upload. Try exporting it at a smaller size.",
  "upload.errConnection":
    "The connection was lost during the upload. Check your signal and try again.",
  "upload.errGeneric": "The upload could not be completed. Please try again.",
  "upload.errSendAgain":
    "This upload link expired, so the file has to be sent again. Please choose the file once more.",
  "upload.ofTotal": "{done} of {total}",
  "upload.timeLeft": "about {time} left",
  "upload.calculating": "calculating time left…",
  "upload.keepTabOpen": "Keep this tab open — closing it will stop the upload.",
  "upload.leaveWarning": "Your upload isn't finished. If you leave now, it will be lost.",
  "upload.recoveryTitle": "Your last upload didn't finish",
  "upload.recoveryBody":
    "To continue where it stopped, choose the exact same video file again: {file}. Choosing any other file starts a new upload from 0%.",
  "upload.discardUnfinished": "Discard unfinished upload",
  "upload.discarded": "Unfinished upload discarded.",
  "upload.freshStart": "Different file — this is a new upload, starting from 0%.",

  // One-time upload confirmation (used while identity verification is off)
  "confirm.checkbox":
    "I confirm I'm 18 or older and that my videos are made by me, not generated with AI.",
  "confirm.continue": "Continue",
  "confirm.error": "Something went wrong. Please try again.",
  "confirm.bannedTitle": "Uploading isn't available on this account",
  "confirm.bannedBody": "You can still watch everything on Vodsters.",

  // Identity verification gate (upload)
  "verify.gateTitle": "Only real humans upload on Vodsters",
  "verify.intro":
    "Before your first upload, our partner Didit checks that you're a real person, 18 years old or older, with only one creator account. We do this to guarantee high-quality, human-created content for the audience.",
  "verify.consentBody":
    "We don't store your ID or your selfie on Vodsters, we only keep a note that you're verified. Didit keeps your verification data for up to 2 years. Accounts banned for breaking our rules get an identity ban by face, so the same person can't return with a new account.",
  "verify.age": "Find more information in our",
  "verify.privacy": "privacy policy.",
  "verify.consentCheckbox":
    "I agree to Didit verifying my identity, including my face, as described in the Privacy Policy.",
  "verify.start": "Verify my identity",
  "verify.starting": "Connecting…",
  "verify.checking": "Checking your verification…",
  "verify.checkingBody":
    "You're back from verification. We're confirming the result — this usually takes a few seconds. You can leave this page and come back.",
  "verify.resume": "Continue verification",
  "verify.unfinishedTitle": "Finish your verification",
  "verify.unfinishedBody":
    "You started verifying your identity but didn't finish. Continue where you left off.",

  "verify.rejectedNote":
    "Your previous verification attempt didn't go through. You can try once more — if it keeps failing, we'll review it by hand.",
  "verify.reviewTitle": "Verification under review",
  "verify.reviewBody":
    "Your verification needs a manual review. We'll check it as soon as possible — you can't upload until then, but you can keep watching everything.",
  "verify.contact": "Questions? Contact us at",
  "verify.bannedTitle": "Uploading isn't available on this account",
  "verify.bannedBody":
    "This account can't upload videos because it was linked to a previously banned identity. You can still watch everything.",
  "verify.errorTitle": "Something went wrong",
  "verify.errorBody":
    "We couldn't reach the verification service. Please try again in a moment.",
  "verify.retry": "Try again",
  "time.lessThanMinute": "less than a minute",
  "time.minute": "1 minute",
  "time.minutes": "{count} minutes",
  "time.hour": "1 hour",
  "time.hours": "{count} hours",
  "time.hoursMinutes": "{hours} h {minutes} min",


  // Sign in dialog
  "signin.title": "Sign in to continue",
  "signin.upload": "You need a Vodsters account to upload a video.",
  "signin.watch": "Sign in to watch full episodes and keep your history.",
  "signin.connecting": "Connecting…",
  "signin.google": "Continue with Google",
  "signin.keepBrowsing": "You can keep browsing Vodsters without an account.",

  // Report dialog
  "report.titleVideo": "Report video",
  "report.titleComment": "Report comment",
  "report.description": "Tell us what's wrong. Reports are private and reviewed by the Vodsters team.",
  "report.notePlaceholder": "Add an optional note (max 500 characters)",
  "report.submit": "Submit report",
  "report.duplicate": "You've already reported this — we'll review it.",
  "report.thanks": "Thanks — we'll review this.",
  "report.failed": "Could not submit your report. Please try again.",
  "report.reason.spam": "Spam",
  "report.reason.harmful": "Harmful or dangerous",
  "report.reason.sexual": "Sexual content",
  "report.reason.hateful": "Hateful or abusive",
  "report.reason.other": "Other",


  // Install prompt
  "install.title": "Install Vodsters",
  "install.body": "Add Vodsters to your home screen for the full app experience.",
  "install.button": "Install",
  "install.iosBefore": "Tap the",
  "install.iosAfter": "Share icon, then",
  "install.iosAdd": "“Add to Home Screen”",
  "install.dismiss": "Dismiss install prompt",

  // Footer / errors
  "footer.rights": "Vodsters. All rights reserved.",
  "footer.privacy": "Privacy Policy",
  "footer.terms": "Terms of Use",
  "error.notFoundTitle": "Page not found",
  "error.notFoundBody": "The page you're looking for doesn't exist or has been moved.",
  "error.goHome": "Go home",
  "error.title": "This page didn't load",
  "error.body": "Something went wrong on our end. You can try refreshing or head back home.",
  "error.retry": "Try again",

  // Counts / dates
  "count.view": "{count} view",
  "count.views": "{count} views",
  "count.subscriber": "{count} subscriber",
  "count.subscribers": "{count} subscribers",
  "date.today": "today",
  "date.dayAgo": "{count} day ago",
  "date.daysAgo": "{count} days ago",
  "date.weekAgo": "{count} week ago",
  "date.weeksAgo": "{count} weeks ago",
  "date.monthAgo": "{count} month ago",
  "date.monthsAgo": "{count} months ago",
  "date.yearAgo": "{count} year ago",
  "date.yearsAgo": "{count} years ago",
  "time.justNow": "just now",
  "time.minuteAgo": "{count} minute ago",
  "time.minutesAgo": "{count} minutes ago",
  "time.hourAgo": "{count} hour ago",
  "time.hoursAgo": "{count} hours ago",
} as const;

export type TranslationKey = keyof typeof en;

const es: Record<TranslationKey, string> = {
  "common.cancel": "Cancelar",
  "common.save": "Guardar",
  "common.saving": "Guardando…",
  "common.edit": "Editar",
  "common.delete": "Eliminar",
  "common.report": "Denunciar",
  "common.reply": "Responder",
  "common.signIn": "Iniciar sesión",
  "common.logOut": "Cerrar sesión",
  "common.loading": "Cargando…",
  "common.showMore": "Mostrar más",
  "common.showLess": "Mostrar menos",
  "common.more": "...más",
  "common.close": "Cerrar",
  "common.uploadFile": "Subir archivo",
  "common.title": "Título",
  "common.description": "Descripción",
  "common.category": "Categoría",
  "common.thumbnail": "Miniatura",
  "common.details": "Detalles",
  "common.tryAgain": "Reintentar",

  "top.searchPlaceholder": "Buscar...",
  "top.searchAria": "Buscar videos y canales",
  "top.search": "Buscar",
  "top.closeSearch": "Cerrar búsqueda",
  "top.whatIsVodsters": "¿Qué es Vodsters?",
  "top.aboutShort": "Acerca de",
  "top.upload": "Subir",
  "top.accountMenu": "Menú de cuenta",
  "top.myChannel": "Mi canal",
  "top.myVideos": "Mis videos",
  "top.whiteMode": "Modo blanco",
  "top.on": "SÍ",
  "top.off": "NO",
  "top.language": "Idioma",

  "welcome.title": "¡Bienvenido a Vodsters!",
  "welcome.srDescription": "Un mensaje de bienvenida del fundador de Vodsters.",
  "welcome.p1":
    "Vodsters es una plataforma diseñada para preservar a los creadores humanos de contenido largo y de alta calidad.",
  "welcome.p2":
    "El contenido generado por IA está inundando internet, y cada vez es más difícil competir contra contenido de baja calidad y bots que publican miles de videos de todo tipo cada día.",
  "welcome.p3":
    "Por eso creamos Vodsters, específicamente para preservar la conexión humana y la autenticidad de los creadores humanos.",
  "welcome.p4":
    "Ahora mismo esto es un prototipo temprano. Es completamente gratis, todavía no hay monetización, y lo estás viendo desde el principio. Si estás aquí, llegaste temprano, y eso significa mucho. ¡Gracias!",
  "welcome.discord": "Únete a nuestro Discord:",
  "welcome.signature": "Santiago - CEO Vodsters",
  "welcome.contact": "Escríbeme con comentarios o consultas comerciales a:",

  "nav.home": "Inicio",
  "nav.history": "Historial",
  "nav.subscriptions": "Suscripciones",
  "nav.explore": "Explorar",
  "nav.openMenu": "Abrir menú",

  "home.recommended": "Recomendados",
  "home.emptyCategoryTitle": "Todavía no hay videos en esta categoría.",
  "home.emptyCategoryBody": "Sé el primero en subir uno en {category}.",
  "home.emptyTitle": "Todavía no hay videos",
  "home.emptyBody": "Sé el primero en subir uno.",
  "home.uploadCta": "Subir un video",
  "home.loadFailed": "No se pudieron cargar los videos:",

  "watch.play": "Reproducir {title}",
  "watch.tapToUnmute": "Toca para activar el sonido",
  "player.play": "Reproducir",
  "player.pause": "Pausa",
  "player.mute": "Silenciar",
  "player.volume": "Volumen",
  "player.seek": "Buscar",
  "player.settings": "Ajustes",
  "player.fullscreen": "Pantalla completa",
  "player.speed": "Velocidad",
  "player.quality": "Calidad",
  "player.auto": "Automática",
  "player.normal": "Normal",
  "watch.subscribe": "Suscribirse",
  "watch.subscribed": "Suscrito",
  "watch.like": "Me gusta",
  "watch.dislike": "No me gusta",
  "watch.moreOptions": "Más opciones",
  "watch.upNext": "A continuación",
  "watch.nothingElse": "Todavía no hay nada más para ver.",
  "watch.notLoaded": "No se pudo cargar este video.",
  "watch.notExist": "Este video no existe.",
  "watch.share": "Compartir",

  "share.title": "Comparte este video",
  "share.description": "Copia el enlace o compártelo directamente en una app.",
  "share.linkLabel": "Enlace del video",
  "share.copy": "Copiar",
  "share.copied": "Copiado",

  "comments.one": "Comentario",
  "comments.many": "Comentarios",
  "comments.addPlaceholder": "Añade un comentario…",
  "comments.submit": "Comentar",
  "comments.signInPrompt": "Inicia sesión para comentar…",
  "comments.empty": "Todavía no hay comentarios. Sé el primero en comentar.",
  "comments.replyPlaceholder": "Añade una respuesta…",
  "comments.editPlaceholder": "Edita tu comentario",
  "comments.options": "Opciones del comentario",
  "comments.edited": " (editado)",
  "comments.hideReplies": "Ocultar {count} respuestas",
  "comments.hideReply": "Ocultar 1 respuesta",
  "comments.viewReplies": "Ver {count} respuestas",
  "comments.viewReply": "Ver 1 respuesta",
  "comments.confirmDelete": "¿Eliminar este comentario?",
  "comments.confirmDeleteReplies": "¿Eliminar este comentario y sus {count} respuestas?",
  "comments.confirmDeleteReply": "¿Eliminar este comentario y su respuesta?",

  "notif.title": "Notificaciones",
  "notif.aria": "Notificaciones",
  "notif.empty": "Todavía no hay notificaciones.",
  "notif.options": "Opciones de la notificación",
  "notif.markUnread": "Marcar como no leída",
  "notif.markRead": "Marcar como leída",
  "notif.remove": "Eliminar esta notificación",
  "notif.commented": "comentó",
  "notif.replied": "respondió",
  "notif.mentioned": "te mencionó",
  "notif.uploaded": "subió",
  "sub.all": "Todas",
  "sub.none": "Ninguna",
  "sub.unsubscribe": "Anular suscripción",

  "channel.videos": "Videos",
  "channel.emptyVideos": "Este creador todavía no ha publicado videos públicos.",
  "channel.customize": "Personalizar canal",
  "channel.addDescription":
    "Añade una descripción para que los espectadores sepan de qué trata tu canal.",
  "channel.changeBanner": "Cambiar imagen de portada",
  "channel.changeAvatar": "Cambiar foto de perfil",
  "channel.notExist": "Este canal no existe.",
  "channel.loadFailed": "No se pudo cargar el canal:",
  "channel.chooseImage": "Elige un archivo de imagen.",
  "channel.imageTooBig": "Las imágenes deben pesar 5 MB o menos.",
  "channel.avatarUpdated": "Foto de perfil actualizada",
  "channel.bannerUpdated": "Portada actualizada",
  "channel.uploadFailed": "No se pudo subir el archivo",

  "customize.title": "Personalizar canal",
  "customize.name": "Nombre",
  "customize.namePlaceholder": "El nombre de tu canal",
  "customize.handle": "Usuario",
  "customize.handlePlaceholder": "tuusuario",
  "customize.handleHint":
    "Entre 3 y 30 letras minúsculas, números, puntos o guiones bajos. Debe ser único.",
  "customize.descriptionPlaceholder": "Cuéntales a los espectadores sobre tu canal",
  "customize.links": "Enlaces",
  "customize.linkPlaceholder": "https://ejemplo.com (enlace {n})",
  "customize.linkAria": "Enlace {n}",
  "customize.nameRequired": "Escribe un nombre para el canal.",
  "customize.saved": "Canal actualizado",
  "customize.saveFailed": "No se pudieron guardar los cambios.",

  "search.title": "Buscar",
  "search.resultsFor": "Resultados de búsqueda para",
  "search.typeTitle": "Escribe una búsqueda",
  "search.typeBody": "Usa la barra de búsqueda de arriba para encontrar videos y canales.",
  "search.noResultsTitle": "No se encontraron resultados",
  "search.noResultsBody": "Nada coincidió con “{query}”. Prueba con otra búsqueda.",
  "search.failed": "La búsqueda falló:",

  "history.title": "Historial",
  "history.loading": "Cargando tu historial…",
  "history.signInTitle": "Inicia sesión para ver tu historial",
  "history.signInBody": "Tu historial de reproducción es privado de tu cuenta.",
  "history.emptyTitle": "Todavía no hay historial",
  "history.emptyBody": "Los videos que reproduzcas aparecerán aquí, del más reciente al más antiguo.",

  "subs.title": "Suscripciones",
  "subs.loading": "Cargando videos de tus canales…",
  "subs.signInTitle": "Inicia sesión para ver tus suscripciones",
  "subs.signInBody": "Sigue canales y sus últimos videos aparecerán aquí.",
  "subs.emptyTitle": "Todavía no hay suscripciones",
  "subs.emptyBody": "Sigue un canal y sus videos más recientes aparecerán aquí.",
  "subs.browseCta": "Explorar videos",

  "yours.title": "Tus videos",
  "yours.signInBody": "Inicia sesión para ver los videos que has subido.",
  "yours.loading": "Cargando tus videos…",
  "yours.empty": "Todavía no has subido ningún video.",
  "yours.uploadFirst": "Sube tu primer video",
  "yours.colVideo": "Video",
  "yours.colVisibility": "Visibilidad",
  "yours.colDate": "Fecha",
  "yours.colViews": "Vistas",
  "yours.colComments": "Comentarios",
  "yours.uploaded": "Subido",
  "yours.processing": "Procesando…",
  "yours.failed":
    "La subida falló: este vídeo ya no está disponible. Elimínalo y vuelve a subirlo.",
  "yours.public": "Público",
  "yours.private": "Privado",
  "yours.optionsFor": "Opciones de {title}",
  "yours.visibilityFor": "Visibilidad de {title}",
  "yours.deleted": "Video eliminado",
  "yours.deleteFailed": "No se pudo eliminar el video",
  "yours.visibilityUpdated": "Visibilidad actualizada",
  "yours.visibilityFailed": "No se pudo actualizar la visibilidad",

  "upload.title": "Subir video",
  "upload.dragDrop": "Arrastra y suelta archivos de video para subirlos",
  "upload.selectFiles": "Seleccionar archivos",
  "upload.checkingLength": "Comprobando la duración del video…",
  "upload.chooseVideo": "Elige un archivo de video.",
  "upload.descriptionPlaceholder": "Cuéntales a los espectadores de qué trata este video",
  "upload.thumbPreview": "Vista previa de la miniatura",
  "upload.readyToPost": "Listo para publicar",
  "upload.queued": "En cola para procesar…",
  "upload.processingPct": "Procesando video {pct}%",
  "upload.retryingFrom": "Conexión perdida — reintentando desde {pct}%",
  "upload.continuing": "Continuando la subida",
  "upload.uploading": "Subiendo",
  "upload.post": "Publicar",
  "upload.posting": "Publicando…",
  "upload.posted": "Video publicado",
  "upload.saveFailed": "No se pudo guardar el video",
  "upload.gone": "Esta subida ya no se puede publicar: vuelve a subir el video.",
  "upload.waitProcessing": "Espera a que termine el procesamiento para publicar",
  "upload.updated": "Video actualizado",
  "upload.updateFailed": "No se pudo actualizar el video",
  "upload.thumbFailed": "No se pudo subir la miniatura. El video no se publicó; vuelve a intentarlo o quita la imagen seleccionada.",
  "upload.thumbFailedKeep": "No se pudo subir la miniatura; se mantiene la actual.",
  "upload.minDuration":
    "Los videos deben durar al menos 5 minutos. Vodsters es para videos de formato largo.",
  "upload.errLinkExpired": "El enlace de subida caducó. Vuelve a intentar la subida.",
  "upload.errTooLarge": "Este archivo es demasiado grande. Prueba a exportarlo con menor tamaño.",
  "upload.errConnection":
    "Se perdió la conexión durante la subida. Comprueba tu señal e inténtalo de nuevo.",
  "upload.errGeneric": "No se pudo completar la subida. Inténtalo de nuevo.",
  "upload.errSendAgain":
    "Este enlace de subida caducó, así que el archivo debe enviarse otra vez. Vuelve a elegir el archivo.",
  "upload.ofTotal": "{done} de {total}",
  "upload.timeLeft": "quedan unos {time}",
  "upload.calculating": "calculando el tiempo restante…",
  "upload.keepTabOpen": "Mantén esta pestaña abierta: si la cierras, la subida se detendrá.",
  "upload.leaveWarning": "Tu subida no ha terminado. Si sales ahora, se perderá.",
  "upload.recoveryTitle": "Tu última subida no terminó",
  "upload.recoveryBody":
    "Para continuar donde se detuvo, elige exactamente el mismo archivo de video: {file}. Si eliges otro archivo, la subida empezará de nuevo desde el 0%.",
  "upload.discardUnfinished": "Descartar la subida sin terminar",
  "upload.discarded": "Subida sin terminar descartada.",
  "upload.freshStart": "Archivo distinto: esta es una subida nueva, desde el 0%.",

  // One-time upload confirmation (used while identity verification is off)
  "confirm.checkbox":
    "Confirmo que tengo 18 años o más y que mis vídeos los hago yo, no están generados con IA.",
  "confirm.continue": "Continuar",
  "confirm.error": "Algo salió mal. Inténtalo de nuevo.",
  "confirm.bannedTitle": "Esta cuenta no puede subir vídeos",
  "confirm.bannedBody": "Puedes seguir viendo todo en Vodsters.",

  // Identity verification gate (upload)
  "verify.gateTitle": "Solo personas reales suben contenido a Vodsters",
  "verify.intro":
    "Antes de tu primera subida, nuestro socio Didit comprueba que eres una persona real, mayor de 18 años y que solo tienes una cuenta de creador. Lo hacemos para garantizar contenido de alta calidad creado por personas para la audiencia.",
  "verify.consentBody":
    "No almacenamos tu documento de identidad ni tu selfie en Vodsters; solo conservamos una anotación de que estás verificado. Didit conserva tus datos de verificación durante un máximo de 2 años. Las cuentas bloqueadas por incumplir nuestras normas reciben un bloqueo de identidad por rostro, para que la misma persona no pueda volver con una cuenta nueva.",
  "verify.age": "Encuentra más información en nuestra",
  "verify.privacy": "política de privacidad.",
  "verify.consentCheckbox":
    "Acepto que Didit verifique mi identidad, incluido mi rostro, tal como se describe en la Política de Privacidad.",
  "verify.start": "Verificar mi identidad",
  "verify.starting": "Conectando…",
  "verify.checking": "Comprobando tu verificación…",
  "verify.checkingBody":
    "Has vuelto de la verificación. Estamos confirmando el resultado: suele tardar unos segundos. Puedes cerrar esta página y volver más tarde.",
  "verify.resume": "Continuar la verificación",
  "verify.unfinishedTitle": "Termina tu verificación",
  "verify.unfinishedBody":
    "Empezaste a verificar tu identidad pero no terminaste. Continúa donde lo dejaste.",

  "verify.rejectedNote":
    "Tu intento de verificación anterior no pasó. Puedes intentarlo una vez más; si vuelve a fallar, lo revisaremos a mano.",
  "verify.reviewTitle": "Verificación en revisión",
  "verify.reviewBody":
    "Tu verificación necesita una revisión manual. La atenderemos lo antes posible: no podrás subir vídeos hasta entonces, pero puedes seguir viéndolo todo.",
  "verify.contact": "¿Dudas? Escríbenos a",
  "verify.bannedTitle": "Este cuenta no puede subir vídeos",
  "verify.bannedBody":
    "Esta cuenta no puede subir vídeos porque se vinculó a una identidad previamente bloqueada. Aun así puedes seguir viéndolo todo.",
  "verify.errorTitle": "Algo salió mal",
  "verify.errorBody":
    "No pudimos conectarnos al servicio de verificación. Inténtalo de nuevo en un momento.",
  "verify.retry": "Reintentar",
  "time.lessThanMinute": "menos de un minuto",
  "time.minute": "1 minuto",
  "time.minutes": "{count} minutos",
  "time.hour": "1 hora",
  "time.hours": "{count} horas",
  "time.hoursMinutes": "{hours} h {minutes} min",


  "signin.title": "Inicia sesión para continuar",
  "signin.upload": "Necesitas una cuenta de Vodsters para subir un video.",
  "signin.watch": "Inicia sesión para ver videos completos y guardar tu historial.",
  "signin.connecting": "Conectando…",
  "signin.google": "Continuar con Google",
  "signin.keepBrowsing": "Puedes seguir explorando Vodsters sin cuenta.",

  "report.titleVideo": "Denunciar video",
  "report.titleComment": "Denunciar comentario",
  "report.description":
    "Cuéntanos qué ocurre. Las denuncias son privadas y las revisa el equipo de Vodsters.",
  "report.notePlaceholder": "Añade una nota opcional (máx. 500 caracteres)",
  "report.submit": "Enviar denuncia",
  "report.duplicate": "Ya denunciaste esto — lo revisaremos.",
  "report.thanks": "Gracias — lo revisaremos.",
  "report.failed": "No se pudo enviar tu denuncia. Inténtalo de nuevo.",
  "report.reason.spam": "Spam",
  "report.reason.harmful": "Dañino o peligroso",
  "report.reason.sexual": "Contenido sexual",
  "report.reason.hateful": "Odioso o abusivo",
  "report.reason.other": "Otro",


  "install.title": "Instalar Vodsters",
  "install.body": "Añade Vodsters a tu pantalla de inicio para la experiencia completa.",
  "install.button": "Instalar",
  "install.iosBefore": "Toca el icono",
  "install.iosAfter": "Compartir y luego",
  "install.iosAdd": "“Añadir a pantalla de inicio”",
  "install.dismiss": "Descartar el aviso de instalación",

  "footer.rights": "Vodsters. Todos los derechos reservados.",
  "footer.privacy": "Política de privacidad",
  "footer.terms": "Términos de uso",
  "error.notFoundTitle": "Página no encontrada",
  "error.notFoundBody": "La página que buscas no existe o se ha movido.",
  "error.goHome": "Ir al inicio",
  "error.title": "Esta página no se cargó",
  "error.body": "Algo salió mal por nuestra parte. Prueba a recargar o vuelve al inicio.",
  "error.retry": "Reintentar",

  "count.view": "{count} vista",
  "count.views": "{count} vistas",
  "count.subscriber": "{count} suscriptor",
  "count.subscribers": "{count} suscriptores",
  "date.today": "hoy",
  "date.dayAgo": "hace {count} día",
  "date.daysAgo": "hace {count} días",
  "date.weekAgo": "hace {count} semana",
  "date.weeksAgo": "hace {count} semanas",
  "date.monthAgo": "hace {count} mes",
  "date.monthsAgo": "hace {count} meses",
  "date.yearAgo": "hace {count} año",
  "date.yearsAgo": "hace {count} años",
  "time.justNow": "ahora mismo",
  "time.minuteAgo": "hace {count} minuto",
  "time.minutesAgo": "hace {count} minutos",
  "time.hourAgo": "hace {count} hora",
  "time.hoursAgo": "hace {count} horas",
};

const dictionaries: Record<Lang, Record<TranslationKey, string>> = { en, es };

export type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

export function translate(
  lang: Lang,
  key: TranslationKey,
  vars?: Record<string, string | number>,
): string {
  const template = dictionaries[lang][key] ?? en[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

function detectLang(): Lang {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "es" || stored === "en") return stored;
  } catch {
    /* storage unavailable */
  }
  const candidates =
    typeof navigator !== "undefined"
      ? [...(navigator.languages ?? []), navigator.language]
      : [];
  return candidates.some((tag) => typeof tag === "string" && tag.toLowerCase().startsWith("es"))
    ? "es"
    : "en";
}

type I18nValue = { lang: Lang; setLang: (next: Lang) => void; t: Translate };

const I18nContext = createContext<I18nValue>({
  lang: "en",
  setLang: () => {},
  t: (key, vars) => translate("en", key, vars),
});

export function I18nProvider({ children }: { children: ReactNode }) {
  // Server render and first client render both use English so hydration
  // matches; the visitor's real language is applied right after.
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    const detected = detectLang();
    if (detected !== "en") setLangState(detected);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const value = useMemo<I18nValue>(
    () => ({ lang, setLang, t: (key, vars) => translate(lang, key, vars) }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}
