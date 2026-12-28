; Keni Mail signs up as an email app when the user asks for it in Settings.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegKey HKCU "Software\Classes\KeniMail.mailto"
    DeleteRegKey HKCU "Software\Clients\Mail\Keni Mail"
    DeleteRegValue HKCU "Software\RegisteredApplications" "Keni Mail"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "app.keni.mail"
  ${endIf}
!macroend
