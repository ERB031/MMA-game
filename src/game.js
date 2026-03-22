/**
 * Core Game class — decoupled from any UI.
 * Manages all game state and logic for both browser and CLI.
 */

import { GameState } from './engine/game-state.js';

export class Game {
  constructor() {
    this.state = null;
    this.listeners = {};
  }

  on(event, fn) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(fn);
  }

  emit(event, data) {
    for (const fn of this.listeners[event] || []) fn(data);
  }

  newGame(orgName, takeOverOrgId = null) {
    this.state = new GameState();
    this.state.init(orgName, takeOverOrgId);
    this.emit('init', this.getSummary());
    this.emit('news', this.state.newsLog);
  }

  getSummary() {
    return this.state.getSummary();
  }

  getPlayerRoster() {
    return this.state.getPlayerRoster();
  }

  getRosterByWeightClass(weightClass) {
    return this.state.getRosterByWeightClass(weightClass);
  }

  getAllOrgs() {
    return [this.state.playerOrg, ...this.state.cpuOrgs];
  }

  getRankings(weightClass) {
    return this.state.getRankings(weightClass);
  }

  getFinancials() {
    return this.state.getFinancials();
  }

  getFreeAgents() {
    return this.state.freeAgents || [];
  }

  getFighter(fighterId) {
    return this.state.getFighter(fighterId);
  }

  scheduleEvent(matchups) {
    const result = this.state.schedulePlayerEvent(matchups);
    if (result) {
      this.emit('eventScheduled', result);
    }
    return result;
  }

  advanceWeek() {
    const results = this.state.advanceWeek();
    this.emit('weekAdvanced', {
      summary: this.getSummary(),
      events: results.events,
      fightResults: results.fightResults,
      news: results.news,
    });
    return results;
  }

  signFighter(fighterId) {
    return this.state.signFreeAgent(fighterId);
  }

  releaseFighter(fighterId) {
    return this.state.releaseFighter(fighterId);
  }

  setTrainingFocus(fighterId, focus) {
    return this.state.setTrainingFocus(fighterId, focus);
  }

  setFighterGym(fighterId, gymId) {
    return this.state.setFighterGym(fighterId, gymId);
  }

  getAllGyms() {
    return this.state.getAllGyms();
  }

  getGym(gymId) {
    return this.state.getGym(gymId);
  }

  getNewsLog() {
    return this.state.newsLog || [];
  }

  getLastEventResults() {
    return this.state.lastEventResults;
  }

  getEventHistory() {
    return this.state.eventHistory || [];
  }

  // Save/Load
  serialize() {
    return JSON.stringify(this.state.toJSON());
  }

  loadSave(json) {
    this.state = new GameState();
    this.state.fromJSON(JSON.parse(json));
    this.emit('init', this.getSummary());
  }

  saveToSlot(slot) {
    const key = `mma-save-${slot}`;
    const data = this.serialize();
    localStorage.setItem(key, data);
    localStorage.setItem(`${key}-meta`, JSON.stringify({
      orgName: this.state.playerOrg.name,
      week: this.state.week,
      savedAt: new Date().toISOString(),
    }));
  }

  loadFromSlot(slot) {
    const key = `mma-save-${slot}`;
    const data = localStorage.getItem(key);
    if (data) {
      this.loadSave(data);
      return true;
    }
    return false;
  }

  static getSaveSlots() {
    const slots = [];
    for (let i = 1; i <= 5; i++) {
      const meta = localStorage.getItem(`mma-save-${i}-meta`);
      slots.push({
        slot: i,
        meta: meta ? JSON.parse(meta) : null,
      });
    }
    return slots;
  }
}
