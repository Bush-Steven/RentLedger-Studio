// Shared residential tenancy wording for the server and the browser preview.
(function(root){
 const defaults={
  rentDue:'on the first day of each calendar month in advance. For a partial first or final month, rent is calculated in proportion to the days of the agreed tenancy in that month',
  paymentMethod:'bank transfer to an account nominated in writing by the landlord. The landlord will confirm the payment details before payment is due. Any alternative method must be agreed in writing',
  utilities:'The tenant pays for electricity, water, internet and other individually metered or subscribed services used by the tenant. The landlord pays common area costs unless a separate charge and its basis are agreed in writing. Meter readings and any agreed charges should be recorded at handover. Neither party may unlawfully interrupt essential services.',
  depositTerms:'The deposit secures unpaid lawful charges and damage caused by the tenant or their guests beyond fair wear and tear. It is not the final month’s rent unless both parties agree in writing. After the tenant returns possession and keys, the landlord will provide an itemized account and return the undisputed balance within 30 days, subject to any earlier deadline required by law. Any outstanding bills must be supported and reconciled promptly when available.',
  noticeTerms:'The fixed term ends on the date stated unless lawfully extended or ended earlier. Either party may propose an early ending by written agreement. Where a party has a lawful right to terminate, that party must give the notice and follow the procedures required by applicable law. Notices should be delivered to the service addresses stated in this agreement by a lawful method. Each party should notify the other in writing of any change of service address. Continued occupation after expiry is subject to applicable law and any written renewal.',
  houseRules:'The tenant and guests must respect neighbours, keep shared areas clear and follow reasonable lawful building rules provided in writing. Pets require the landlord’s written consent where lawful. The tenant must obtain written consent before subletting or assigning the tenancy, subject to applicable law.',
  maintenanceContact:'the landlord using the contact details stated in this agreement',
  inventory:'At move-in and move-out, the parties should jointly inspect the premises, record existing damage, meter readings, fixtures, furnishings and keys, and retain a dated copy of the record and any photographs. Fair wear and tear is allowed. Either party may record a disagreement on the handover record.'
 };
 const api={defaults};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else root.RentLedgerTerms=api;
})(globalThis);
