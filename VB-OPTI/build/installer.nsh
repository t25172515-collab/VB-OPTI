!macro customInstall
  ; Crée le dossier de téléchargements de VB OPTI
  CreateDirectory "$PROFILE\Downloads\VB OPTI Downloads"
!macroend
!macro customUnInstall
  ; Pendant une mise à jour : aucune question, rien n'est supprimé (tes réglages et la tâche de démarrage sont gardés)
  ${ifNot} ${isUpdated}
    ; Vraie désinstallation : remettre les réglages Windows comme avant ? (jamais fait sans ta réponse ; en désinstallation silencieuse : non)
    IfFileExists "$INSTDIR\VB OPTI.exe" 0 vbopti_suite
      MessageBox MB_YESNO|MB_ICONQUESTION "Remettre aussi tes reglages Windows comme avant (ceux modifies par VB OPTI) ?" /SD IDNO IDNO vbopti_suite
      ExecWait '"$INSTDIR\VB OPTI.exe" --restaurer-tout'
    vbopti_suite:
    nsExec::Exec 'schtasks /Delete /TN "VB OPTI" /F'
    ; RMDir sans /r : ne supprime le dossier que s'il est vide (tes fichiers sont gardes)
    RMDir "$PROFILE\Downloads\VB OPTI Downloads"
  ${endIf}
!macroend
