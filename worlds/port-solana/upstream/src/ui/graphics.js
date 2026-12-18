const svg = (w,h,d) => '<svg aria-hidden="true" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" fill="currentColor">'+d+'</svg>';
const path = d=>'<path d="'+d+'"/>';
export const health = svg(14,14,path('M5 0H9V5H14V9H9V14H5V9H0V5H5Z'));
export const armor = svg(14,16,path('M7 0L14 2V7Q14 12 7 16Q0 12 0 7V2ZM7 3V13Q11 10 11 7V4Z'));
// Field signatures for inventory slots. Each glyph reads at 20 px.
export const icons=Object.fromEntries(Object.entries({
  pulse:'M3 13H13L18 8L23 19L29 2L35 24L40 10L44 13H55',
  rail:'M4 9H23L32 4H53M4 17H24L33 12H53M4 24H23L33 19H53',
  plasma:'M7 15Q12 2 21 13T35 13T51 11M7 21Q12 8 21 19T35 19T51 17M7 9Q12 -4 21 7T35 7T51 5',
  lance:'M4 13L22 10L29 2L35 10L54 13L35 16L29 24L22 16Z'
}).map(([id,d])=>[id,svg(58,26,'<path d="'+d+'" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>')]));

// Wide stencil wordmark cut on the same axis as the Meridian vanes.
export const logo=svg(668,156,`
<g fill="none" stroke="currentColor" stroke-width="4">
<path d="M4 35V6H19Q28 6 28 14T19 23H5M101 35V6H116Q125 6 125 14T116 23H101M114 23L126 35M147 6H174M160 6V35"/>
<rect x="50" y="6" width="29" height="28" rx="10"/>
</g>
<path opacity=".6" d="M202 19H428V21H202Z"/>
<text x="667" y="29" font-family="Consolas, monospace" font-size="28" letter-spacing="6" text-anchor="end" fill="#bcf4ed">10 000 CE</text>
<g fill="none" stroke="currentColor" stroke-linejoin="bevel" stroke-width="14">
<path d="M86 68H25Q9 68 9 82V92Q9 106 25 106H65Q82 106 82 122V134Q82 148 65 148H2"/>
<rect x="121" y="68" width="86" height="80" rx="29"/>
<path d="M251 61V148H323M348 152L396 64L443 152M481 155V65L565 151V61M586 152L626 64L662 152"/>
</g><path fill="#bcf4ed" d="M383 138H408L414 149H377ZM616 138H636L641 149H611ZM152 108 164 96 176 108 164 120Z"/>
`);
