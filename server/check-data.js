import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({ 
    include: { 
      sites: true,
      siteMemberships: {
        include: { site: true }
      }
    } 
  });
  console.log(`Users: ${users.length}`);
  
  for (const user of users) {
    const owned = user.sites.length;
    const memberships = user.siteMemberships.length;
    console.log(`- ${user.email} (Owned: ${owned}, Memberships: ${memberships})`);
  }

  const allSites = await prisma.site.findMany();
  console.log(`\nTotal Sites in DB: ${allSites.length}`);
  for (const site of allSites) {
    console.log(`- Site: ${site.name} (ID: ${site.id}, API Key: ${site.apiKey}, Owner ID: ${site.ownerId})`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
