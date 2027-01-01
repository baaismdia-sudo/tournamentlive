import PosterStudioPage from "../features/showcase/PosterStudioPage";
import ChatPage from "../features/chat/ChatPage";
import type { RouteObject } from "react-router-dom";
import { RequireAuth } from "./guards";
import OrganizerLayout from "../layouts/OrganizerLayout";
import DashboardHomePage from "../pages/organizer/DashboardHomePage";
import TournamentWizardPage from "../pages/organizer/TournamentWizardPage";
import MyTournamentsPage from "../pages/organizer/MyTournamentsPage";
import TournamentDetailPage from "../pages/organizer/TournamentDetailPage";
import TeamsPage from "../pages/organizer/TeamsPage";
import PlayersPage from "../pages/organizer/PlayersPage";
import PlayerProfilePage from "../pages/organizer/PlayerProfilePage";
import FixturesPage from "../pages/organizer/FixturesPage";
import MatchesPage from "../pages/organizer/MatchesPage";
import SponsorsPage from "../pages/organizer/SponsorsPage";
import GalleryPage from "../pages/organizer/GalleryPage";
import NewsPage from "../pages/organizer/NewsPage";
import WebsiteSettingsPage from "../pages/organizer/WebsiteSettingsPage";
import AdvancedBrandingPage from "../pages/organizer/AdvancedBrandingPage";
import CustomPagesPage from "../pages/organizer/CustomPagesPage";
import NavigationBuilderPage from "../pages/organizer/NavigationBuilderPage";
import MediaLibraryPage from "../pages/organizer/MediaLibraryPage";
import DownloadsPage from "../pages/organizer/DownloadsPage";
import CustomDomainPage from "../pages/organizer/CustomDomainPage";
import SubscriptionPage from "../pages/organizer/SubscriptionPage";
import RentalEnquiryPage from "../pages/organizer/RentalEnquiryPage";
import InvoicesPage from "../pages/organizer/InvoicesPage";
import OrganizerSettingsPage from "../pages/organizer/OrganizerSettingsPage";
import HelpCenterPage from "../pages/organizer/HelpCenterPage";
import VenuesPage from "../pages/organizer/VenuesPage";
import OfficialsPage from "../pages/organizer/OfficialsPage";
import GroupsPage from "../pages/organizer/GroupsPage";
import PointsTablePage from "../pages/organizer/PointsTablePage";
import LiveScoresOverviewPage from "../pages/organizer/LiveScoresOverviewPage";
import ScorekeeperMatchControlPage from "../pages/scorekeeper/ScorekeeperMatchControlPage";
import ResultsPage from "../pages/organizer/ResultsPage";
import SupportPage from "../pages/organizer/SupportPage";
import { OrganizerAnalyticsPage, OrganizerNotificationsPage, OrganizerStreamingPage, OrganizerStatisticsPage } from "../pages/organizer/OrganizerDataPages";

export const organizerRoutes: RouteObject[] = [
  {
    path: "/dashboard",
    element: (
      <RequireAuth roles={["organizer", "manager"]}>
        <OrganizerLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <DashboardHomePage /> },
      { path: "tournaments/new", element: <TournamentWizardPage /> },
      { path: "tournaments", element: <MyTournamentsPage /> },
      { path: "tournaments/:id", element: <TournamentDetailPage /> },
      { path: "teams", element: <TeamsPage /> },
      { path: "players", element: <PlayersPage /> },
      { path: "players/:id", element: <PlayerProfilePage /> },
      { path: "fixtures", element: <FixturesPage /> },
      { path: "matches", element: <MatchesPage /> },
      { path: "sponsors", element: <SponsorsPage /> },
      { path: "gallery", element: <GalleryPage /> },
      { path: "news", element: <NewsPage /> },
      { path: "website", element: <WebsiteSettingsPage /> },
      { path: "branding", element: <AdvancedBrandingPage /> },
      { path: "pages", element: <CustomPagesPage /> },
      { path: "navigation", element: <NavigationBuilderPage /> },
      { path: "media", element: <MediaLibraryPage /> },
      { path: "poster-studio", element: <PosterStudioPage /> },
      { path: "downloads", element: <DownloadsPage /> },
      { path: "domain", element: <CustomDomainPage /> },
      { path: "subscription", element: <SubscriptionPage /> },
      { path: "subscription/enquire", element: <RentalEnquiryPage /> },
      { path: "invoices", element: <InvoicesPage /> },
      { path: "settings", element: <OrganizerSettingsPage /> },
      { path: "help", element: <HelpCenterPage /> },
      { path: "venues", element: <VenuesPage /> },
      { path: "officials", element: <OfficialsPage /> },
      { path: "groups", element: <GroupsPage /> },
      { path: "points-table", element: <PointsTablePage /> },
      { path: "live-scores", element: <LiveScoresOverviewPage /> },
      { path: "live-scores/:id", element: <ScorekeeperMatchControlPage organizerWorkspace /> },
      { path: "results", element: <ResultsPage /> },
      { path: "messages", element: <RequireAuth roles={["organizer"]}><ChatPage /></RequireAuth> },
      { path: "support", element: <SupportPage /> },
      { path: "statistics", element: <OrganizerStatisticsPage /> },
      { path: "streaming", element: <OrganizerStreamingPage /> },
      { path: "notifications", element: <OrganizerNotificationsPage /> },
      { path: "analytics", element: <OrganizerAnalyticsPage /> },
    ],
  },
];
