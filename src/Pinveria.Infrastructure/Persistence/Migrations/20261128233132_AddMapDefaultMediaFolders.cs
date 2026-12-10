using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Pinveria.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261128233132_AddMapDefaultMediaFolders : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<Guid>(
            name: "CategoriesFolderId",
            table: "Maps",
            type: "uuid",
            nullable: true);

        migrationBuilder.AddColumn<Guid>(
            name: "MarkersFolderId",
            table: "Maps",
            type: "uuid",
            nullable: true);

        migrationBuilder.AddColumn<Guid>(
            name: "StylesFolderId",
            table: "Maps",
            type: "uuid",
            nullable: true);

        migrationBuilder.CreateIndex(
            name: "IX_Maps_CategoriesFolderId",
            table: "Maps",
            column: "CategoriesFolderId");

        migrationBuilder.CreateIndex(
            name: "IX_Maps_MarkersFolderId",
            table: "Maps",
            column: "MarkersFolderId");

        migrationBuilder.CreateIndex(
            name: "IX_Maps_StylesFolderId",
            table: "Maps",
            column: "StylesFolderId");

        migrationBuilder.AddForeignKey(
            name: "FK_Maps_MediaFolders_CategoriesFolderId",
            table: "Maps",
            column: "CategoriesFolderId",
            principalTable: "MediaFolders",
            principalColumn: "Id",
            onDelete: ReferentialAction.SetNull);

        migrationBuilder.AddForeignKey(
            name: "FK_Maps_MediaFolders_MarkersFolderId",
            table: "Maps",
            column: "MarkersFolderId",
            principalTable: "MediaFolders",
            principalColumn: "Id",
            onDelete: ReferentialAction.SetNull);

        migrationBuilder.AddForeignKey(
            name: "FK_Maps_MediaFolders_StylesFolderId",
            table: "Maps",
            column: "StylesFolderId",
            principalTable: "MediaFolders",
            principalColumn: "Id",
            onDelete: ReferentialAction.SetNull);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropForeignKey(
            name: "FK_Maps_MediaFolders_CategoriesFolderId",
            table: "Maps");

        migrationBuilder.DropForeignKey(
            name: "FK_Maps_MediaFolders_MarkersFolderId",
            table: "Maps");

        migrationBuilder.DropForeignKey(
            name: "FK_Maps_MediaFolders_StylesFolderId",
            table: "Maps");

        migrationBuilder.DropIndex(
            name: "IX_Maps_CategoriesFolderId",
            table: "Maps");

        migrationBuilder.DropIndex(
            name: "IX_Maps_MarkersFolderId",
            table: "Maps");

        migrationBuilder.DropIndex(
            name: "IX_Maps_StylesFolderId",
            table: "Maps");

        migrationBuilder.DropColumn(
            name: "CategoriesFolderId",
            table: "Maps");

        migrationBuilder.DropColumn(
            name: "MarkersFolderId",
            table: "Maps");

        migrationBuilder.DropColumn(
            name: "StylesFolderId",
            table: "Maps");
    }
}
