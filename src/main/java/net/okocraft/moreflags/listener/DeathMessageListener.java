package net.okocraft.moreflags.listener;

import com.sk89q.worldguard.LocalPlayer;
import com.sk89q.worldguard.WorldGuard;
import com.sk89q.worldguard.bukkit.WorldGuardPlugin;
import com.sk89q.worldguard.protection.flags.StateFlag;
import com.sk89q.worldguard.protection.regions.ProtectedRegion;
import net.kyori.adventure.text.Component;
import net.okocraft.moreflags.CustomFlags;
import net.okocraft.moreflags.Main;
import net.okocraft.moreflags.util.FlagUtil;
import org.bukkit.GameRules;
import org.bukkit.Statistic;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.player.PlayerStatisticIncrementEvent;
import org.bukkit.metadata.FixedMetadataValue;
import org.bukkit.metadata.MetadataValue;
import org.bukkit.scoreboard.Team;

import java.util.HashSet;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

public class DeathMessageListener implements Listener {

    public static final String METADATA_KEY = "no_see_death_message";

    private final Main plugin;

    private final MetadataValue noSeeMeta;

    public DeathMessageListener(Main plugin) {
        this.plugin = plugin;
        this.noSeeMeta = new FixedMetadataValue(
                Optional.ofNullable(plugin.getServer().getPluginManager()
                        .getPlugin("ToggleDeathMessage")).orElse(plugin),
                null
        );
    }

    @SuppressWarnings("deprecation")
    @EventHandler(priority = EventPriority.LOW, ignoreCancelled = true)
    private void putMetaOnPlayerDeath(PlayerDeathEvent event) {
        Player player = event.getPlayer();
        Boolean showDeathMessage = player.getWorld().getGameRuleValue(GameRules.SHOW_DEATH_MESSAGES);
        if (!showDeathMessage || event.getDeathMessage() == null) {
            return;
        }

        LocalPlayer dead = WorldGuardPlugin.inst().wrapPlayer(event.getPlayer());
        Set<Player> players = new HashSet<>(plugin.getServer().getOnlinePlayers());

        if (!FlagUtil.testState(dead, CustomFlags.SEND_DEATH_MESSAGE)) {
            players.forEach(p -> {
                LocalPlayer lp = WorldGuardPlugin.inst().wrapPlayer(p);
                if (!WorldGuard.getInstance().getPlatform().getSessionManager().hasBypass(lp, lp.getWorld())) {
                    p.setMetadata(METADATA_KEY, noSeeMeta);
                }
            });
            return;
        }

        players.removeIf(p -> {
            if (!FlagUtil.testState(p, CustomFlags.RECEIVE_DEATH_MESSAGE)) {
                p.setMetadata(METADATA_KEY, noSeeMeta);
                return true;
            } else {
                return false;
            }
        });

        Map<ProtectedRegion, StateFlag.State> flagValue =
                FlagUtil.queryAllValues(dead.getLocation(), dead, CustomFlags.ISOLATE_DEATH_MESSAGE);
        flagValue.values().removeIf(s -> s == StateFlag.State.DENY);
        if (!flagValue.isEmpty()) {
            players.removeIf(p -> {
                if (!FlagUtil.contains(p, flagValue.keySet())) {
                    p.setMetadata(METADATA_KEY, noSeeMeta);
                    return true;
                }

                LocalPlayer lp = WorldGuardPlugin.inst().wrapPlayer(p);
                Map<ProtectedRegion, StateFlag.State> playerFlagValue =
                        FlagUtil.queryAllValues(lp.getLocation(), lp, CustomFlags.ISOLATE_DEATH_MESSAGE);
                playerFlagValue.values().removeIf(s -> s == StateFlag.State.DENY);

                if (playerFlagValue.keySet().iterator().next().getPriority() > flagValue.keySet().iterator().next().getPriority()) {
                    p.setMetadata(METADATA_KEY, noSeeMeta);
                    return true;
                }

                return false;
            });
        } else {
            players.removeIf(p -> {
                LocalPlayer lp = WorldGuardPlugin.inst().wrapPlayer(p);
                Map<ProtectedRegion, StateFlag.State> playerFlagValue =
                        FlagUtil.queryAllValues(lp.getLocation(), lp, CustomFlags.ISOLATE_DEATH_MESSAGE);
                playerFlagValue.values().removeIf(s -> s == StateFlag.State.DENY);

                if (!playerFlagValue.isEmpty()) {
                    p.setMetadata(METADATA_KEY, noSeeMeta);
                    return true;
                }

                return false;
            });
        }

        for (Player p : plugin.getServer().getOnlinePlayers()) {
            if (players.contains(p) || !p.hasMetadata(METADATA_KEY)) {
                continue;
            }

            LocalPlayer lp = WorldGuardPlugin.inst().wrapPlayer(p);
            if (WorldGuard.getInstance().getPlatform().getSessionManager().hasBypass(lp, lp.getWorld())) {
                p.removeMetadata(METADATA_KEY, noSeeMeta.getOwningPlugin());
            }
        }
    }

    /**
     * Filters player death message.<br>
     * This method removes the original death message and resends it, so it may break plugins hiding or modifying death messages with same way.<br>
     * The death reason displayed on the death screen is kept by {@link PlayerDeathEvent#deathScreenMessageOverride(Component)}.
     *
     * @param event player death event.
     */
    @SuppressWarnings("deprecation")
    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void filterMessageOnPlayerDeath(PlayerDeathEvent event) {
        if (plugin.getServer().getPluginManager().getPlugin("ToggleDeathMessage") != null) {
            return;
        }

        if (event.getDeathMessage() == null) {
            return;
        }

        Set<Player> onlinePlayers = new HashSet<>(plugin.getServer().getOnlinePlayers());
        onlinePlayers.removeIf(p -> p.hasMetadata(METADATA_KEY));
        if (onlinePlayers.isEmpty()) {
            event.setDeathSound(null);
            return;
        }

        Player player = event.getEntity();
        Team team = player.getScoreboard().getPlayerTeam(player);
        if (team != null) {
            Team.OptionStatus deathMessageOption = team.getOption(Team.Option.DEATH_MESSAGE_VISIBILITY);
            switch (deathMessageOption) {
                case NEVER:
                    // Hide for everyone
                    onlinePlayers.clear();
                    break;
                case FOR_OTHER_TEAMS:
                    // Hide for other teams: only teammates (excluding the victim) can see it, as in vanilla.
                    onlinePlayers.removeIf(onlinePlayer -> onlinePlayer.equals(player)
                            || !team.equals(onlinePlayer.getScoreboard().getEntryTeam(onlinePlayer.getName())));
                    break;
                case FOR_OWN_TEAM:
                    // Hide for own team: only players outside the victim's team can see it, as in vanilla.
                    onlinePlayers.removeIf(onlinePlayer -> team.equals(onlinePlayer.getScoreboard().getEntryTeam(onlinePlayer.getName())));
                    break;
                case ALWAYS:
                default:
                    break;
            }
        }

        try {
            // Paper
            Component deathMessage = event.deathMessage();
            if (deathMessage == null) {
                return;
            }
            if (event.deathScreenMessageOverride() == null) {
                event.deathScreenMessageOverride(deathMessage);
            }
            event.deathMessage(null);
            plugin.getServer().getConsoleSender().sendMessage(deathMessage);
            for (Player onlinePlayer : onlinePlayers) {
                onlinePlayer.sendMessage(deathMessage);
            }
        } catch (NoClassDefFoundError | NoSuchMethodError e) {
            // Spigot
            String deathMessage = event.getDeathMessage();
            if (deathMessage == null) {
                return;
            }
            event.setDeathMessage(null);
            for (Player onlinePlayer : onlinePlayers) {
                onlinePlayer.sendMessage(deathMessage);
            }
        }
    }

    /**
     * Triggers removing meta AFTER player death event listener with MONITOR priority.
     *
     * @param event event when fired player's statistic is changed.
     */
    @EventHandler(priority = EventPriority.LOWEST)
    private void onPlayerStatisticIncrement(PlayerStatisticIncrementEvent event) {
        if (plugin.getServer().getPluginManager().getPlugin("ToggleDeathMessage") != null) {
            return;
        }

        if (event.getStatistic() == Statistic.DEATHS) {
            plugin.getServer().getOnlinePlayers().forEach(p -> p.removeMetadata(METADATA_KEY, plugin));
        }
    }
}
