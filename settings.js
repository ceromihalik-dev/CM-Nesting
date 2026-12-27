/* Apply settings in place so open projects and undo stacks survive. */
(()=>{
  $('preferences').onclick=()=>{
    if(blocked())return;
    const names=Object.entries(languageNames).map(([v,n])=>'<option value="'+v+'"'+(v===i18n.lang?' selected':'')+'>'+n+'</option>').join('');
    dialog('Einstellungen','<label for="appLanguage">Sprache</label><select id="appLanguage" translate="no">'+names+'</select>'+
      '<p class="muted">Die Sprache gilt für alle Fenster und das Handbuch. Projekte bleiben unverändert.</p>'+
      '<label for="displayUnit">Maßeinheit</label><select id="displayUnit"><option value="mm">mm</option><option value="cm">cm</option><option value="in">Zoll (in)</option></select>'+
      '<p class="muted">Plattenmaße und Abstände. DXF und Projektdaten bleiben in mm.</p>'+
      '<label class="toggle">Leistungsdaten anzeigen<input type="checkbox" id="showPerformance" '+(performanceBar.enabled()?'checked':'')+'></label>'+
      '<p class="muted">CPU · RAM · Threads</p>'+
      flag('enableOffcuts','Reststückverwaltung',inventory098.enabled())+
      '<p class="muted">Gemeinsames Reststücklager auf diesem Rechner. Beim Ausschalten bleiben Bestand und Reservierungen erhalten.</p><p id="languageError" role="alert"></p>',[['Abbrechen'],['Übernehmen',null,'primary']]);
    $('displayUnit').value=units.get();
    const apply=$('modalButtons').querySelector('.primary');
    apply.onclick=async()=>{
      const next=$('appLanguage').value,unit=$('displayUnit').value,foot=$('showPerformance').checked,offcuts=$('enableOffcuts').checked;
      apply.disabled=true;
      try{
        await i18n.set(next);
        if(units.get()!==unit)units.set(unit);
        if(offcuts!==inventory098.enabled())localWrite('offcuts',offcuts);
        localWrite('performance',foot);performanceBar.configure(foot);
        if(apply.isConnected)modal.close();
      }catch{if(apply.isConnected){$('languageError').textContent='Die Sprache konnte nicht gespeichert werden.';apply.disabled=false;}}
    };
  };
  i18n.init();performanceBar.configure(localRead('performance',true)!==false);
})();
