import { dataSource, env } from '../config/env';
import { withDeviceCopy } from '../lib/deviceCopy';
import { supabase } from '../lib/supabase';
import { createSupabaseActivitiesService, mockActivitiesService } from './activities/activitiesService';
import type { ActivitiesService } from './activities/types';
import { createSupabaseAuditService, mockAuditService, type AuditService } from './audit/auditService';
import { mockDashboardService } from './dashboard/mockDashboardService';
import { createSupabaseDocumentationService, createUploadQueue, mockDocumentationService, type DocumentationService } from './documentation/documentationService';
import { createSupabaseDashboardService } from './dashboard/supabaseDashboardService';
import type { DashboardService } from './dashboard/types';
import { createImsInventoryService, createSampleImsService } from './inventory/imsInventoryService';
import { createInventoryStore } from './inventory/inventoryStore';
import { createSupabaseMapService, mockMapService } from './map/mapService';
import type { MapService } from './map/types';
import { createSupabaseOnboardingService, mockOnboardingService, type OnboardingService } from './onboarding/onboardingService';
import { createSupabaseChatService, mockChatService, type ChatService } from './chat/chatService';
import { createSupabaseDailyXpService, mockDailyXpService, type DailyXpService } from './dailyXp/dailyXpService';
import { createSupabaseProfileService, mockProfileService, type ProfileService } from './profiles/profileService';
import { createSupabaseProjectsService, mockProjectsService, type ProjectsService } from './projects/projectsService';
import { createSupabaseResourcesService, mockResourcesService } from './resources/resourcesService';
import type { ResourcesService } from './resources/types';
import { createSupabaseStaffService, mockStaffService } from './staff/staffService';
import type { StaffService } from './staff/types';
import { createSupabaseStaffBoard, mockStaffBoard, type StaffBoardService } from './tasks/staffBoard';
import { createOfflineTasks, type OfflineTasksService } from './tasks/offlineTasks';
import { createSupabaseTasksService, mockTasksService } from './tasks/tasksService';
import { createSupabaseTaskExtras, mockTaskExtras, type TaskExtrasService } from './tasks/taskExtras';
import { createSupabaseReflections, mockReflections, type ReflectionsService } from './verse/reflectionsService';
import { createMockGuestService, createSupabaseGuestService, type GuestOverview, type GuestService } from './guest/guestService';
import { createMockForumService, createSupabaseForumService, type ForumService } from './guest/forum';
import { createMockPdmService, createPdmOutbox, createSupabasePdmService, type PdmService } from './pdm/pdmService';

export type { DashboardService } from './dashboard/types';
export { driveUploadService, DriveNotConfiguredError } from './googleDrive';

/** The one place that decides whether the dashboard shows sample or live data. */
export const dashboardService: DashboardService = withDeviceCopy(
  dataSource === 'supabase' && supabase ? createSupabaseDashboardService(supabase) : mockDashboardService,
  'dashboard',
  // Read-only Home cards: offline they show the last copy saved on this device.
  ['getSummary', 'getMyTasks', 'getOngoingProjects', 'getRecentActivity', 'getStockLevels', 'getWeeklyResponse', 'getNotifications'],
);

/** Inventory data source, wrapped in the offline-first store (outbox + cached snapshot). */
const live = dataSource === 'supabase' && supabase ? supabase : null;
// Stock lives in PHILRADS IMS; the portal shows it (receiving and releasing happen in the IMS).
export const inventoryStore = createInventoryStore(live ? createImsInventoryService(live) : createSampleImsService(env.imsUrl));

/** Shared files and links (Resources module). */
export const resourcesService: ResourcesService = withDeviceCopy(live ? createSupabaseResourcesService(live) : mockResourcesService, 'resources', ['list']);

/** Portal accounts, roles and invitations (Staff page, administrators only). */
export const staffService: StaffService = live ? createSupabaseStaffService(live) : mockStaffService;

/** Tasks, XP, kudos and the team goal (Tasks module). Works offline: changes wait on the device and sync later. */
export const tasksService: OfflineTasksService = createOfflineTasks(live ? createSupabaseTasksService(live) : mockTasksService);

/** Comments on tasks and task templates (online only). */
export const taskExtras: TaskExtrasService = live ? createSupabaseTaskExtras(live) : mockTaskExtras;

/** Live Map: places (offline: the last copy on this device) and today's team check-ins. */
export const mapService: MapService = withDeviceCopy(live ? createSupabaseMapService(live) : mockMapService, 'map', ['listPlaces']);

/** Documentation: field photos, videos and reports in the PHILRADS Google Drive folder. */
export const documentationService: DocumentationService = live ? createSupabaseDocumentationService(live) : mockDocumentationService;
/** Uploads in progress: they carry on while staff move around the portal. */
export const uploadQueue = createUploadQueue(documentationService);

/** Projects: programs and projects with milestones, reporting deadlines and team. */
export const projectsService: ProjectsService = live ? createSupabaseProjectsService(live) : mockProjectsService;

/** Profiles: photo, position, phone and bio (Profile page). */
export const profileService: ProfileService = live ? createSupabaseProfileService(live) : mockProfileService;

/** The admin log (Logs page, administrators only). */
export const auditService: AuditService = live ? createSupabaseAuditService(live) : mockAuditService;

/** First-run progress (Get started), saved to the person's account and kept on the device. */
export const onboardingService: OnboardingService = live ? createSupabaseOnboardingService(live) : mockOnboardingService;

/** Daily check-in XP (+10 once per Manila day), decided by the account. */
export const dailyXpService: DailyXpService = live ? createSupabaseDailyXpService(live) : mockDailyXpService;

/** Project team chats: live messages, typing, GIFs (team-only, enforced by the account). */
export const chatService: ChatService = live ? createSupabaseChatService(live) : mockChatService;

/** Statistics: PHILRADS projects and activities since 2023 (where, when, who was served). */
export const activitiesService: ActivitiesService = withDeviceCopy(live ? createSupabaseActivitiesService(live) : mockActivitiesService, 'activities', ['list']);

/** Staff Tasks: who is carrying what, accepting tasks and nudges. */
export const staffBoardService: StaffBoardService = live ? createSupabaseStaffBoard(live) : mockStaffBoard;

/** PDM: post-distribution monitoring interviews (enumerators fill them in; pdm.read sees them all). */
// Offline, the results show the last copy saved on this phone.
export const pdmService: PdmService = withDeviceCopy(live ? createSupabasePdmService(live) : createMockPdmService(), 'pdm', ['list']);
/** Finished interviews wait on the phone until there's a connection. */
export const pdmOutbox = createPdmOutbox(pdmService, async () => (live ? ((await live.auth.getSession()).data.session?.user.id ?? null) : 'sample'));

/** Verse of the Day: short reflections staff share on today's verse. */
export const reflectionsService: ReflectionsService = live ? createSupabaseReflections(live) : mockReflections;

/** Sample-mode guest map: the sample activities and public kinds of place, without anything private. */
async function sampleGuestOverview(): Promise<GuestOverview> {
  const [acts, places] = await Promise.all([mockActivitiesService.list(), mockMapService.listPlaces()]);
  const sites = acts
    .filter((a) => a.lat !== null && a.lng !== null)
    .map((a) => ({ id: a.id, year: a.year, program: a.program, response: a.response, activity: a.activity, site: a.site, lat: a.lat!, lng: a.lng!, dateLabel: a.dateLabel, startDate: a.startDate, households: a.householdsServed, individuals: a.individualsServed, status: a.status }));
  return {
    sites,
    places: places
      .filter((p) => ['office', 'response_site', 'distribution_point', 'evacuation_center'].includes(p.kind))
      .map((p) => ({ id: p.id, name: p.name, kind: p.kind, lat: p.lat, lng: p.lng, address: p.address })),
    totals: {
      activities: acts.length,
      individuals: acts.reduce((n, a) => n + (a.individualsServed ?? 0), 0),
      households: acts.reduce((n, a) => n + (a.householdsServed ?? 0), 0),
      places: new Set(acts.map((a) => a.site.trim().toLowerCase())).size,
      since: acts.length ? Math.min(...acts.map((a) => a.year)) : null,
    },
  };
}

/** Guest pages (no account): the map, Disaster News, PHILReads, drives, merch and messages; edited by guest.manage. */
export const guestService: GuestService = live ? createSupabaseGuestService(live) : createMockGuestService(sampleGuestOverview);

/** The guest community (forum): posts, comments, upvotes and reports; moderated by guest.manage. */
export const forumService: ForumService = live ? createSupabaseForumService(live) : createMockForumService();
