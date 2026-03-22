/**
 * Rankings system — per-weight-class rankings with champion tracking.
 */

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export class RankingsManager {
  constructor() {
    // weightClass => { champion: fighterId|null, rankings: [fighterId, ...] (top 15) }
    this.divisions = {};
    this.titleDefenses = {}; // championId => count
    this.mandatoryDefenseDue = {}; // championId => weekDue
  }

  /**
   * Initialize rankings for a weight class from a list of fighters.
   */
  initDivision(weightClass, fighters) {
    const sorted = [...fighters].sort((a, b) => {
      const ratingA = this._rating(a);
      const ratingB = this._rating(b);
      return ratingB - ratingA;
    });

    this.divisions[weightClass] = {
      champion: sorted.length > 0 ? sorted[0].id : null,
      rankings: sorted.slice(1, 16).map(f => f.id),
    };
  }

  /**
   * Get ranking info for a weight class.
   */
  getDivision(weightClass) {
    return this.divisions[weightClass] || { champion: null, rankings: [] };
  }

  /**
   * Get all divisions.
   */
  getAllDivisions() {
    return this.divisions;
  }

  /**
   * Get a fighter's rank in their division.
   * Returns: { isChampion, rank (1-15 or null if unranked) }
   */
  getFighterRank(fighterId, weightClass) {
    const div = this.divisions[weightClass];
    if (!div) return { isChampion: false, rank: null };

    if (div.champion === fighterId) return { isChampion: true, rank: 0 };

    const idx = div.rankings.indexOf(fighterId);
    if (idx >= 0) return { isChampion: false, rank: idx + 1 };

    return { isChampion: false, rank: null };
  }

  /**
   * Update rankings after a fight result.
   */
  updateAfterFight(weightClass, winnerId, loserId, method, wasTitleFight = false) {
    const div = this.divisions[weightClass];
    if (!div) return [];

    const changes = [];

    if (wasTitleFight) {
      if (div.champion === loserId) {
        // Title change!
        changes.push({ type: 'title_change', newChampion: winnerId, oldChampion: loserId });
        div.champion = winnerId;

        // Remove winner from rankings if ranked
        const winnerIdx = div.rankings.indexOf(winnerId);
        if (winnerIdx >= 0) div.rankings.splice(winnerIdx, 1);

        // Add old champ to rankings
        div.rankings.unshift(loserId);
        if (div.rankings.length > 15) div.rankings.pop();

        this.titleDefenses[winnerId] = 0;
        this.mandatoryDefenseDue[winnerId] = null;
      } else {
        // Champion retained
        changes.push({ type: 'title_defense', champion: winnerId });
        this.titleDefenses[winnerId] = (this.titleDefenses[winnerId] || 0) + 1;
      }
    } else {
      // Regular fight — winner moves up, loser moves down
      const winnerIdx = div.rankings.indexOf(winnerId);
      const loserIdx = div.rankings.indexOf(loserId);

      if (winnerIdx >= 0 && loserIdx >= 0) {
        // Both ranked — swap if winner was below loser
        if (winnerIdx > loserIdx) {
          div.rankings.splice(winnerIdx, 1);
          div.rankings.splice(loserIdx, 0, winnerId);
          changes.push({ type: 'rank_swap', fighter: winnerId, from: winnerIdx + 1, to: loserIdx + 1 });
        }
      } else if (winnerIdx < 0 && loserIdx >= 0) {
        // Unranked beat ranked — winner enters rankings
        if (loserIdx <= 14) {
          div.rankings.splice(loserIdx + 1, 0, winnerId);
          if (div.rankings.length > 15) div.rankings.pop();
          changes.push({ type: 'new_ranking', fighter: winnerId, rank: loserIdx + 2 });
        }
      } else if (winnerIdx >= 0) {
        // Ranked beat unranked — small boost
        const boost = method.includes('KO') || method.includes('Submission') ? 2 : 1;
        const newIdx = Math.max(0, winnerIdx - boost);
        if (newIdx !== winnerIdx) {
          div.rankings.splice(winnerIdx, 1);
          div.rankings.splice(newIdx, 0, winnerId);
          changes.push({ type: 'rank_up', fighter: winnerId, from: winnerIdx + 1, to: newIdx + 1 });
        }
      }
    }

    return changes;
  }

  /**
   * Check if a champion should be stripped (inactive too long).
   */
  checkMandatoryDefense(weightClass, currentWeek) {
    const div = this.divisions[weightClass];
    if (!div || !div.champion) return null;

    const dueWeek = this.mandatoryDefenseDue[div.champion];
    if (dueWeek && currentWeek > dueWeek) {
      return { championId: div.champion, weightClass };
    }
    return null;
  }

  /**
   * Strip a champion.
   */
  stripChampion(weightClass) {
    const div = this.divisions[weightClass];
    if (!div || !div.champion) return;

    const oldChamp = div.champion;
    div.rankings.unshift(oldChamp);
    if (div.rankings.length > 15) div.rankings.pop();
    div.champion = null;
    delete this.titleDefenses[oldChamp];
    delete this.mandatoryDefenseDue[oldChamp];

    return oldChamp;
  }

  /**
   * Set mandatory defense deadline.
   */
  setMandatoryDeadline(championId, week) {
    this.mandatoryDefenseDue[championId] = week;
  }

  _rating(fighter) {
    const s = fighter.stats || {};
    const base = ((s.striking || 50) + (s.wrestling || 50) + (s.submission || 50) + (s.cardio || 50) + (s.chin || 50)) / 5;
    const winBonus = (fighter.record?.wins || 0) * 0.5;
    const popBonus = (fighter.popularity || 0) * 0.1;
    const streakBonus = (fighter.winStreak || 0) * 2;
    return base + winBonus + popBonus + streakBonus;
  }

  toJSON() {
    return {
      divisions: this.divisions,
      titleDefenses: this.titleDefenses,
      mandatoryDefenseDue: this.mandatoryDefenseDue,
    };
  }

  fromJSON(data) {
    this.divisions = data.divisions || {};
    this.titleDefenses = data.titleDefenses || {};
    this.mandatoryDefenseDue = data.mandatoryDefenseDue || {};
  }
}
