import * as feedbackService from '../services/feedbackService.js';
import * as forumService from '../services/forumService.js';
import * as safetyService from '../services/safetyService.js';
import { readId } from '../utils/http.js';

// Retroalimentación de clases, foros separados y alertas graves (Parte C).
const enviar = (res, data, status = 200) => res.status(status).json({ data });

export const myFeedback = async (req, res) => enviar(res, await feedbackService.myFeedback(req.user, readId(req.params.courseId), req.validQuery));
export const createFeedback = async (req, res) => enviar(res, await feedbackService.createFeedback(req.user, readId(req.params.courseId), req.body), 201);
export const updateFeedback = async (req, res) => enviar(res, await feedbackService.updateFeedback(req.user, readId(req.params.feedbackId), req.body));
export const deleteFeedback = async (req, res) => enviar(res, await feedbackService.deleteFeedback(req.user, readId(req.params.feedbackId)));
export const feedbackSummary = async (req, res) => enviar(res, await feedbackService.courseSummary(req.user, readId(req.params.courseId)));
export const feedbackDetail = async (req, res) => enviar(res, await feedbackService.classDetail(req.user, readId(req.params.courseId), req.validQuery));
export const reportFeedback = async (req, res) => enviar(res, await feedbackService.reportFeedback(req.user, readId(req.params.feedbackId), req.body), 201);

export const rooms = async (req, res) => enviar(res, await forumService.listRooms(req.user));
export const status = async (req, res) => enviar(res, await forumService.myStatus(req.user));
export const acceptRules = async (req, res) => enviar(res, await forumService.acceptRules(req.user));
export const noticesSeen = async (req, res) => enviar(res, await forumService.markNoticesSeen(req.user));
export const topics = async (req, res) => enviar(res, await forumService.listTopics(req.user, req.params.slug, req.validQuery));
export const createTopic = async (req, res) => enviar(res, await forumService.createTopic(req.user, req.params.slug, req.body), 201);
export const topic = async (req, res) => enviar(res, await forumService.getTopic(req.user, readId(req.params.topicId)));
export const reply = async (req, res) => enviar(res, await forumService.reply(req.user, readId(req.params.topicId), req.body), 201);
export const editPost = async (req, res) => enviar(res, await forumService.editPost(req.user, readId(req.params.postId), req.body));
export const deletePost = async (req, res) => enviar(res, await forumService.deletePost(req.user, readId(req.params.postId)));
export const react = async (req, res) => enviar(res, await forumService.toggleReaction(req.user, readId(req.params.postId)));
export const reportPost = async (req, res) => enviar(res, await forumService.reportPost(req.user, readId(req.params.postId), req.body), 201);
export const hidePost = async (req, res) => enviar(res, await forumService.hidePost(req.user, readId(req.params.postId), req.body));
export const moderators = async (req, res) => enviar(res, await forumService.listModerators(req.user));
export const designateModerator = async (req, res) => enviar(res, await forumService.designateModerator(req.user, req.body), 201);
export const removeModerator = async (req, res) => enviar(res, await forumService.removeModerator(req.user, readId(req.params.moderatorId)));

export const alerts = async (req, res) => enviar(res, await safetyService.listAlerts(req.user, req.validQuery));
export const openAlert = async (req, res) => enviar(res, await safetyService.openAlert(req.user, readId(req.params.alertId), req.body));
export const actOnAlert = async (req, res) => enviar(res, await safetyService.actOnAlert(req.user, readId(req.params.alertId), req.body));
export const updateProtocol = async (req, res) => enviar(res, await safetyService.updateProtocol(req.user, req.body));
