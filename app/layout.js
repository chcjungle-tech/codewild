import "./globals.css";
import "./build-hand-in.css";
import "./player-monitor.css";
import "./global-cc.css";
import "./college-management.css";
import "./academy-level-review.css";
import "./academy-retry.css";
import "./academy-companion.css";
import "./cohort-release.css";
import "@fontsource-variable/geist";
import "@fontsource/rajdhani/600.css";
import "@fontsource/rajdhani/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/roboto-mono/400.css";
import "./jungle.css";
import "./game-map.css";
import "./expedition-pages.css";
import "./projects.css";
import "./forms.css";
import "./level-emblems.css";
import "./player-levels.css";
import "./map-navigation.css";
import "./level-briefing.css";
import "./characters.css";
import "./avatar-studio.css";
import "./avatar-sticker-studio.css";
import "./campfire.css";
import "./team-messages.css";
import "./mobile-orientation.css";
import "./camp-residents.css";
import "./pilot.css";
import "./workflow.css";
import "./notifications.css";
import "./alumni-map.css";
import "./game-forms.css";
import "./mission-adventure.css";
import "./blended-header.css";
import "./mission-map.css";
import "./game-loading.css";
import "./flight.css";
import "./research-choice.css";
import "./sky-journey.css";
import "./player-profile.css";
import "./day-one-setup.css";
import "./attendance.css";
import "./staff-help.css";
import "./work-history.css";
import "./flight-mission.css";
import "./flight-briefing.css";
import "./pip.css";
import "./level-one-results.css";
import "./star-guide.css";
import "./level-two-missions.css";
import "./week-one-stars.css";
import "./level-two-comics.css";
import "./level-two-story-board.css";
import "./cohort-calendar.css";
import "./attendance-register.css";
import "./experience-celebration.css";
import "./reward-transitions.css";
import "./level-three-missions.css";
import "./signal-lab.css";
import "./simple-level-three.css";
import "./objectives.css";
import "./flight-finale.css";
import "./first-discovery.css";
import "./vow-brand.css";
import "./expedition-login.css";
import "./college-portal.css";
import "./game-stations.css";
import "./league-medals.css";
import "./team-lab.css";
import "./academy.css";
import "./foundation-missions.css";
import "./code-field-errors.css";
import "./mission-comms.css";
import "./foundation-console.css";
import "./foundation-conversation.css";
import "./flight-experience.css";
import "./cc-dashboard.css";
import "./support-console.css";
import "./typography.css";
import "./navigation-account.css";
import "./cohort-management.css";
import "./trail-objectives.css";
import "./player-level-progression.css";
import "./expedition-setup.css";
import "./college-lifecycle.css";
import "./player-password-reset.css";
import "./investigation-deck.css";
import "./final-flight-ui.css";
import "./code-lab-theme.css";
import "./expedition-theme.css";
import "./lab-workspace.css";
import "./team-repository.css";
import { brand } from "@/lib/brand.js";
import OrientationFrame from "@/components/OrientationFrame";
import "./question-quest-mobile.css";
import "./player-responsive.css";
export const metadata = {
  title: brand.title,
  applicationName: brand.name,
  description: brand.description,
  icons: {icon:[16,32,64,192].map(size=>({url:`${brand.iconPrefix}-${size}.png`,sizes:`${size}x${size}`,type:"image/png"})),apple:[{url:`${brand.iconPrefix}-180.png`,sizes:"180x180",type:"image/png"}]},
};
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        {/* Keep the first paint usable while the main stylesheet downloads. */}
        <style>{`:where(html){background:#071d14;color:#c1cfac}:where(body){margin:0;font-family:Arial,sans-serif}:where(.landscape-required){display:none}`}</style>
      </head>
      <body className="jungle-world">
        <OrientationFrame>{children}</OrientationFrame>
      </body>
    </html>
  );
}
