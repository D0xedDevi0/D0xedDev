import { Client, GatewayIntentBits } from 'discord.js';
import dotenv from 'dotenv';
dotenv.config({ path: '/data/.openclaw/workspace/.env' });

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers] });

client.once('ready', async () => {
    console.log(`Logged in as ${client.user.tag}!`);
    const guilds = client.guilds.cache;
    
    for (const [id, guild] of guilds) {
        console.log(`Guild: ${guild.name} (${guild.id})`);
        const members = await guild.members.fetch();
        
        let scott = members.find(m => m.user.username.toLowerCase().includes('scott') || m.user.globalName?.toLowerCase().includes('scott'));
        
        if (scott) {
             console.log(`Found Scott: ${scott.user.username} (${scott.id})`);
             // Find admin role
             const adminRole = guild.roles.cache.find(role => role.permissions.has('Administrator') && !role.managed);
             if (adminRole) {
                 try {
                     await scott.roles.add(adminRole);
                     console.log(`Gave admin role to Scott in ${guild.name}`);
                 } catch(e) {
                     console.log(`Failed to give role: ${e.message}`);
                 }
             } else {
                 console.log("No non-managed admin role found. Creating one...");
                 try {
                     const newRole = await guild.roles.create({
                         name: 'Based Admin',
                         permissions: ['Administrator'],
                         color: 'Blue'
                     });
                     await scott.roles.add(newRole);
                     console.log(`Created and assigned 'Based Admin' to Scott in ${guild.name}`);
                 } catch (e) {
                     console.log(`Failed to create role: ${e.message}`);
                 }
             }
        } else {
             console.log("Could not find Scott in this guild.");
             console.log("Members available:");
             members.forEach(m => console.log(`- ${m.user.username} (${m.id})`));
        }
    }
    client.destroy();
});

client.login(process.env.DISCORD_BOT_TOKEN);
